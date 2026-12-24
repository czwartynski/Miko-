package pl.miko.asystent;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.AlarmClock;
import android.provider.CalendarContract.Instances;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Słuch, głos, budzik, minutnik i kalendarz: to, czego WebView sam nie potrafi. */
@CapacitorPlugin(
    name = "Assistant",
    permissions = {
        @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR })
    }
)
public class AssistantPlugin extends Plugin {

    private SpeechRecognizer recognizer;
    private PluginCall listenCall;
    private String heard = "";
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean ttsFailed = false;
    private final ArrayList<PluginCall> waiting = new ArrayList<>();
    private final Map<String, PluginCall> speaking = new ConcurrentHashMap<>();
    private int counter = 0;

    private ActivityResultLauncher<IntentSenderRequest> googleLauncher;
    private PluginCall googleCall;

    @Override
    public void load() {
        googleLauncher = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {
            PluginCall call = googleCall; googleCall = null;
            if (call == null) return;
            try { googleDone(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData())); }
            catch (ApiException e) { googleFailed(call, e); }
        });
        tts = new TextToSpeech(getContext(), status -> getActivity().runOnUiThread(() -> {
            ttsReady = status == TextToSpeech.SUCCESS;
            ttsFailed = !ttsReady;
            if (ttsReady) tts.setOnUtteranceProgressListener(progress);
            for (PluginCall call : waiting) sayNow(call);
            waiting.clear();
        }));
    }

    // ---- konto Google: systemowy wybór konta. Google rozpoznaje aplikację po nazwie pakietu i podpisie, więc nie ma tu żadnych kluczy.
    @PluginMethod
    public void googleToken(PluginCall call) {
        boolean ask = Boolean.TRUE.equals(call.getBoolean("ask", false));
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.file"))).build();
        Identity.getAuthorizationClient(getActivity()).authorize(request).addOnSuccessListener(result -> {
            if (!result.hasResolution()) { googleDone(call, result); return; }
            if (!ask) { call.reject("Potrzebne ponowne logowanie.", "login"); return; }
            if (googleCall != null) googleCall.reject("Przerwano.", "cancelled");
            googleCall = call;
            googleLauncher.launch(new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build());
        }).addOnFailureListener(e -> googleFailed(call, e));
    }

    private void googleDone(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null) { call.reject("Google nie dało dostępu.", "denied"); return; }
        call.resolve(new JSObject().put("token", token).put("scopes", String.join(" ", result.getGrantedScopes())));
    }

    private void googleFailed(PluginCall call, Exception e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : -1;
        call.reject("Google: " + code + " " + e.getMessage(), code == 16 ? "cancelled" : code == 7 ? "network" : "g" + code);
    }

    @PluginMethod
    public void googleForget(PluginCall call) {
        Identity.getAuthorizationClient(getActivity()).clearToken(ClearTokenRequest.builder().setToken(call.getString("token", "")).build())
            .addOnCompleteListener(t -> call.resolve());
    }

    /** Nazwa pakietu i odcisk podpisu tej instalacji: te dwie rzeczy wpisuje się w Google Cloud. */
    @PluginMethod
    public void appIdentity(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager(); String name = getContext().getPackageName();
            Signature[] signatures = Build.VERSION.SDK_INT >= 28
                ? pm.getPackageInfo(name, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo.getApkContentsSigners()
                : pm.getPackageInfo(name, PackageManager.GET_SIGNATURES).signatures;
            StringBuilder sha1 = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-1").digest(signatures[0].toByteArray())) sha1.append(sha1.length() == 0 ? "" : ":").append(String.format("%02X", b));
            call.resolve(new JSObject().put("name", name).put("sha1", sha1.toString()));
        } catch (Exception e) { call.reject("Nie mogę odczytać podpisu aplikacji."); }
    }

    // ---- głos

    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        @Override public void onStart(String id) { if (speaking.containsKey(id)) notifyListeners("speakStart", new JSObject()); }
        @Override public void onRangeStart(String id, int start, int end, int frame) {
            if (speaking.containsKey(id)) notifyListeners("speakRange", new JSObject().put("start", start));
        }
        @Override public void onDone(String id) { end(id, null); }
        @Override public void onError(String id) { end(id, "Synteza mowy nie działa."); }
        @Override public void onStop(String id, boolean interrupted) { end(id, "Przerwano."); }
    };

    private void end(String id, String error) {
        PluginCall call = speaking.remove(id);
        if (call == null) return;
        if (error == null) call.resolve(); else call.reject(error);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        getActivity().runOnUiThread(() -> { if (ttsReady || ttsFailed) sayNow(call); else waiting.add(call); });
    }

    private void sayNow(PluginCall call) {
        if (!ttsReady) { call.reject("Brak syntezatora mowy w telefonie."); return; }
        int lang = tts.setLanguage(Locale.forLanguageTag(call.getString("lang", "pl-PL")));
        if (lang == TextToSpeech.LANG_MISSING_DATA || lang == TextToSpeech.LANG_NOT_SUPPORTED) { call.reject("Brak głosu dla tego języka w telefonie."); return; }
        tts.setSpeechRate(call.getFloat("rate", 1f));
        String id = "u" + (++counter);
        speaking.put(id, call);
        if (tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_ADD, new Bundle(), id) != TextToSpeech.SUCCESS) end(id, "Synteza mowy nie działa.");
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            for (PluginCall c : waiting) c.reject("Przerwano.");
            waiting.clear();
            if (ttsReady) tts.stop();
            for (String id : new ArrayList<>(speaking.keySet())) end(id, "Przerwano.");
            call.resolve();
        });
    }

    // ---- słuch

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) requestPermissionForAlias("mic", call, "micAnswer");
        else getActivity().runOnUiThread(() -> startListening(call));
    }

    @PermissionCallback
    private void micAnswer(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) getActivity().runOnUiThread(() -> startListening(call));
        else call.reject("Brak zgody na mikrofon.", "denied");
    }

    private void startListening(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("Brak rozpoznawania mowy.", "unavailable"); return; }
        dropRecognizer();
        listenCall = call;
        heard = "";
        recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onPartialResults(Bundle b) {
                String t = text(b);
                if (!t.isEmpty()) { heard = t; notifyListeners("partial", new JSObject().put("text", t)); }
            }
            @Override public void onResults(Bundle b) { String t = text(b); finish(t.isEmpty() ? heard : t, null); }
            @Override public void onError(int code) {
                if (code == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) finish(null, "denied");
                else if ((code == SpeechRecognizer.ERROR_NETWORK || code == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) && heard.isEmpty()) finish(null, "network");
                else finish(heard, null);
            }
            @Override public void onReadyForSpeech(Bundle b) {}
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float v) {}
            @Override public void onBufferReceived(byte[] b) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onEvent(int type, Bundle b) {}
        });
        recognizer.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "pl-PL"))
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true));
    }

    private static String text(Bundle b) {
        ArrayList<String> list = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return list == null || list.isEmpty() || list.get(0) == null ? "" : list.get(0).trim();
    }

    private void finish(String text, String error) {
        PluginCall call = listenCall;
        listenCall = null;
        dropRecognizer();
        if (call == null) return;
        if (error != null) call.reject(error, error); else call.resolve(new JSObject().put("text", text));
    }

    private void dropRecognizer() {
        if (recognizer != null) { recognizer.destroy(); recognizer = null; }
        if (listenCall != null) { listenCall.resolve(new JSObject().put("text", "")); listenCall = null; }
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        getActivity().runOnUiThread(() -> { if (recognizer != null) recognizer.stopListening(); call.resolve(); });
    }

    @PluginMethod
    public void cancelListening(PluginCall call) {
        getActivity().runOnUiThread(() -> { dropRecognizer(); call.resolve(); });
    }

    // ---- systemowy Zegar

    private void open(PluginCall call, Intent intent) {
        try { getActivity().startActivity(intent); call.resolve(); }
        catch (ActivityNotFoundException | SecurityException e) { call.reject("Nie znalazłem aplikacji Zegar w telefonie."); }
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        open(call, new Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, call.getInt("hour", 7))
            .putExtra(AlarmClock.EXTRA_MINUTES, call.getInt("minute", 0))
            .putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("label", ""))
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true));
    }

    @PluginMethod
    public void setTimer(PluginCall call) {
        open(call, new Intent(AlarmClock.ACTION_SET_TIMER)
            .putExtra(AlarmClock.EXTRA_LENGTH, call.getInt("seconds", 60))
            .putExtra(AlarmClock.EXTRA_MESSAGE, call.getString("label", ""))
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true));
    }

    @PluginMethod
    public void showAlarms(PluginCall call) { open(call, new Intent(AlarmClock.ACTION_SHOW_ALARMS)); }

    @PluginMethod
    public void showTimers(PluginCall call) {
        if (android.os.Build.VERSION.SDK_INT >= 26) open(call, new Intent(AlarmClock.ACTION_SHOW_TIMERS)); else showAlarms(call);
    }

    // ---- kalendarz telefonu (z synchronizowanym kontem Google)

    @PluginMethod
    public void calendar(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) requestPermissionForAlias("calendar", call, "calendarAnswer");
        else readCalendar(call);
    }

    @PermissionCallback
    private void calendarAnswer(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) readCalendar(call);
        else call.reject("Bez zgody na kalendarz nie mogę go sprawdzić.");
    }

    private void readCalendar(PluginCall call) {
        Uri uri = Instances.CONTENT_URI.buildUpon()
            .appendPath(String.valueOf(call.getLong("from"))).appendPath(String.valueOf(call.getLong("to"))).build();
        String[] columns = { Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION };
        JSArray events = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(uri, columns, Instances.VISIBLE + " = 1", null, Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && events.length() < 50) {
                String title = c.getString(0);
                events.put(new JSObject()
                    .put("title", title == null || title.isEmpty() ? "bez tytułu" : title)
                    .put("start", c.getLong(1)).put("end", c.getLong(2))
                    .put("allDay", c.getInt(3) == 1).put("place", c.getString(4)));
            }
            call.resolve(new JSObject().put("events", events));
        } catch (RuntimeException e) {
            call.reject("Nie udało się odczytać kalendarza w telefonie.");
        }
    }

    @Override
    protected void handleOnDestroy() {
        dropRecognizer();
        if (tts != null) tts.shutdown();
    }
}
