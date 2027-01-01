package pl.miko.asystent;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.ContactsContract.CommonDataKinds.Event;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.CalendarContract.Attendees;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import android.provider.CalendarContract.Instances;
import android.provider.CalendarContract.Reminders;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.core.content.FileProvider;
import com.getcapacitor.annotation.ActivityCallback;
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
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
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
        @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }),
        @Permission(alias = "calendarWrite", strings = { Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR }),
        @Permission(alias = "contacts", strings = { Manifest.permission.READ_CONTACTS }),
        @Permission(alias = "phone", strings = { Manifest.permission.CALL_PHONE })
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
        open(call, alarm(call.getInt("hour", 7), call.getInt("minute", 0), call.getString("label", ""), call.getArray("days")));
    }

    // Dni z JavaScriptu: 0 to niedziela. Zegar liczy od 1.
    static Intent alarm(int hour, int minute, String label, org.json.JSONArray days) {
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, hour).putExtra(AlarmClock.EXTRA_MINUTES, minute)
            .putExtra(AlarmClock.EXTRA_MESSAGE, label).putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        java.util.ArrayList<Integer> list = new java.util.ArrayList<>();
        for (int n = 0; days != null && n < days.length(); n++) { int d = days.optInt(n, -1); if (d >= 0 && d < 7) list.add(d + 1); }
        return list.isEmpty() ? i : i.putIntegerArrayListExtra(AlarmClock.EXTRA_DAYS, list);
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
        String[] columns = { Instances.TITLE, Instances.BEGIN, Instances.END, Instances.ALL_DAY, Instances.EVENT_LOCATION, Instances.AVAILABILITY,
            Instances.CALENDAR_DISPLAY_NAME, Instances.OWNER_ACCOUNT, Instances.CALENDAR_ACCESS_LEVEL, Instances.SELF_ATTENDEE_STATUS };
        String[] about = { Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_NAME, Calendars.OWNER_ACCOUNT };
        JSArray calendars = new JSArray(); java.util.HashSet<String> own = new java.util.HashSet<>();
        JSArray events = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(Calendars.CONTENT_URI, about, Calendars.VISIBLE + " = 1", null, Calendars._ID + " ASC")) {
            while (c != null && c.moveToNext()) {
                calendars.put(c.getString(0) == null ? "bez nazwy" : c.getString(0));
                if (c.getString(1) != null && c.getString(1).equals(c.getString(2))) own.add(c.getString(2));
            }
        } catch (RuntimeException e) { /* bez listy kalendarzy nadal pokażemy wydarzenia */ }
        try (Cursor c = getContext().getContentResolver().query(uri, columns, Instances.VISIBLE + " = 1", null, Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && events.length() < 400) {
                if (c.getInt(9) == Attendees.ATTENDEE_STATUS_DECLINED) continue; // odrzucone zaproszenie nie zajmuje czasu
                String title = c.getString(0);
                boolean hidden = c.getInt(8) == Instances.CAL_ACCESS_FREEBUSY; // udostępniono tylko wolny/zajęty
                events.put(new JSObject()
                    .put("title", hidden ? "zajęte" : title == null || title.isEmpty() ? "bez tytułu" : title)
                    .put("start", c.getLong(1)).put("end", c.getLong(2))
                    .put("allDay", c.getInt(3) == 1).put("place", c.getString(4)).put("free", c.getInt(5) == Instances.AVAILABILITY_FREE)
                    .put("calendar", c.getString(6) == null ? "bez nazwy" : c.getString(6)).put("mine", own.contains(c.getString(7))));
            }
            call.resolve(new JSObject().put("events", events).put("calendars", calendars));
        } catch (RuntimeException e) {
            call.reject("Nie udało się odczytać kalendarza w telefonie.");
        }
    }

    // ---- widżet na ekranie głównym
    @PluginMethod
    public void widgetData(PluginCall call) {
        MikoWidget.save(getContext(), call.getString("json", "{}"));
        call.resolve();
    }

    @PluginMethod
    public void workEvents(PluginCall call) {
        call.resolve(new JSObject().put("events", MikoWidget.workEvents(getContext())));
    }

    @PluginMethod
    public void workDone(PluginCall call) {
        MikoWidget.workDone(getContext(), call.getInt("n", 0));
        call.resolve();
    }

    @PluginMethod
    public void widgetPin(PluginCall call) {
        android.appwidget.AppWidgetManager m = android.appwidget.AppWidgetManager.getInstance(getContext());
        boolean asked = android.os.Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported()
            && m.requestPinAppWidget(new android.content.ComponentName(getContext(), Boolean.TRUE.equals(call.getBoolean("icon", false)) ? MikoIcon.class : MikoWidget.class), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }

    // Polecenie z widżetu odbiera się raz; ponowne otwarcie z listy ostatnich aplikacji go nie powtarza.
    @PluginMethod
    public void takeCommand(PluginCall call) {
        Intent i = getActivity().getIntent();
        String command = i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 ? null : i.getStringExtra(MikoWidget.COMMAND);
        String text = i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0 ? null : sharedText(i);
        if (i != null) { i.removeExtra(MikoWidget.COMMAND); i.removeExtra(Intent.EXTRA_TEXT); i.removeExtra(Intent.EXTRA_PROCESS_TEXT); }
        call.resolve(new JSObject().put("command", command).put("text", text));
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        getActivity().setIntent(intent);
        if (intent.hasExtra(MikoWidget.COMMAND) || sharedText(intent) != null) notifyListeners("command", new JSObject());
    }

    // Tekst zaznaczony albo udostępniony z innej aplikacji, np. z poczty.
    private static String sharedText(Intent i) {
        CharSequence t = Intent.ACTION_PROCESS_TEXT.equals(i.getAction()) ? i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)
            : Intent.ACTION_SEND.equals(i.getAction()) ? i.getCharSequenceExtra(Intent.EXTRA_TEXT) : null;
        return t == null || t.length() == 0 ? null : t.subSequence(0, Math.min(t.length(), 100000)).toString();
    }

    // ---- dźwięk przypomnień. Kanału nie da się zmienić po utworzeniu, więc są dwa: zwykły i dzwoniący jak budzik.
    static final String SOFT = "miko-dzwiek", LOUD = "miko-budzik";

    @PluginMethod
    public void reminderChannels(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 26) {
            android.app.NotificationManager m = getContext().getSystemService(android.app.NotificationManager.class);
            Uri sound = Uri.parse("android.resource://" + getContext().getPackageName() + "/" + R.raw.miko_przypomnienie);
            for (boolean loud : new boolean[] { false, true }) {
                android.app.NotificationChannel c = new android.app.NotificationChannel(loud ? LOUD : SOFT, loud ? "Przypomnienia jak budzik" : "Przypomnienia", android.app.NotificationManager.IMPORTANCE_HIGH);
                c.setSound(sound, new android.media.AudioAttributes.Builder().setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(loud ? android.media.AudioAttributes.USAGE_ALARM : android.media.AudioAttributes.USAGE_NOTIFICATION).build());
                c.enableVibration(true); c.setVibrationPattern(new long[] { 0, 400, 200, 400, 200, 400 });
                c.setLockscreenVisibility(android.app.Notification.VISIBILITY_PRIVATE);
                m.createNotificationChannel(c);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void quietAlarms(PluginCall call) {
        org.json.JSONArray items = call.getArray("items"); DoneWatch.move(getContext(), items == null ? new org.json.JSONArray() : items);
        Long until = call.getLong("until", 0L); QuietEnd.set(getContext(), until == null ? 0 : until, call.getString("note", "")); call.resolve();
    }

    @PluginMethod
    public void updateWatch(PluginCall call) { UpdateWatch.set(getContext(), Boolean.TRUE.equals(call.getBoolean("on", true))); org.json.JSONObject k = UpdateWatch.known(getContext()); call.resolve(new JSObject().put("version", k.optString("version")).put("url", k.optString("url"))); }

    @PluginMethod
    public void updateFound(PluginCall call) {
        try { UpdateWatch.found(getContext(), call.getString("version", ""), call.getString("url", "")); call.resolve(); } catch (Exception e) { call.reject("Nie mogę pokazać powiadomienia."); }
    }

    // Pobranie i instalacja nowej wersji. Wynik: „zgoda” (trzeba zezwolić na instalowanie), „system” (resztę robi Android) albo błąd z opisem.
    private PluginCall updating; private Intent updateScreen;

    @PluginMethod
    public void updateInstall(PluginCall call) {
        if (!Updater.ours(call.getString("url"))) { call.reject("Nieznany adres pliku."); return; }
        if (updating != null) { call.reject("Aktualizacja już trwa."); return; }
        if (Updater.allowed(getContext())) { startUpdate(call); return; }
        if (!Boolean.TRUE.equals(call.getBoolean("ask", true))) { call.resolve(new JSObject().put("step", "zgoda")); return; }
        try { startActivityForResult(call, new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName())), "installAllowed"); }
        catch (ActivityNotFoundException e) { call.reject("Ten telefon nie pozwala instalować aplikacji spoza sklepu."); }
    }

    @ActivityCallback
    private void installAllowed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (Updater.allowed(getContext())) startUpdate(call); else call.resolve(new JSObject().put("step", "zgoda"));
    }

    private void startUpdate(PluginCall call) {
        updating = call; android.content.Context c = getContext().getApplicationContext(); String url = call.getString("url");
        Updater.listener = new Updater.Listener() {
            @Override public void progress(int p) { notifyListeners("updateProgress", new JSObject().put("percent", p)); }
            @Override public void confirm(Intent screen) { getActivity().runOnUiThread(() -> { updateScreen = screen; if (onTop) showUpdate(); }); }
            @Override public void failed(String why) { notifyListeners("updateFailed", new JSObject().put("why", why)); }
        };
        new Thread(() -> {
            String bad = null; try { Updater.run(c, url); } catch (Exception e) { android.util.Log.w("Miko", "aktualizacja", e); String m = e.getMessage(); bad = e instanceof IOException && m != null && m.matches("(Serwer|Plik|Pobieranie|Pobrany|Masz).*") ? m : "Nie udało się pobrać aktualizacji. Sprawdź internet i spróbuj jeszcze raz."; }
            updating = null; if (bad == null) call.resolve(new JSObject().put("step", "system")); else call.reject(bad);
        }).start();
    }

    // Okno instalacji wolno pokazać tylko z widocznej aplikacji, dlatego schowany Miko czeka z nim do powrotu.
    private volatile boolean onTop = true;
    private void showUpdate() { Intent i = updateScreen; updateScreen = null; if (i != null) try { getActivity().startActivity(i); } catch (RuntimeException e) { notifyListeners("updateFailed", new JSObject().put("why", "Telefon nie otworzył okna instalacji.")); } }
    @Override protected void handleOnResume() { super.handleOnResume(); onTop = true; showUpdate(); }
    @Override protected void handleOnPause() { super.handleOnPause(); onTop = false; }

    // Co w telefonie może uciszyć przypomnienia.
    @PluginMethod
    public void reminderState(PluginCall call) {
        boolean loud = Boolean.TRUE.equals(call.getBoolean("loud", false)); String why = "";
        android.media.AudioManager audio = getContext().getSystemService(android.media.AudioManager.class);
        if (!androidx.core.app.NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) why = "off";
        else if (Build.VERSION.SDK_INT >= 26) {
            android.app.NotificationChannel c = getContext().getSystemService(android.app.NotificationManager.class).getNotificationChannel(loud ? LOUD : SOFT);
            if (c != null && (c.getImportance() < android.app.NotificationManager.IMPORTANCE_DEFAULT || c.getSound() == null)) why = "channel";
        }
        if (why.isEmpty() && (audio.getStreamVolume(loud ? android.media.AudioManager.STREAM_ALARM : android.media.AudioManager.STREAM_NOTIFICATION) == 0
            || (!loud && audio.getRingerMode() != android.media.AudioManager.RINGER_MODE_NORMAL))) why = "volume";
        if (why.isEmpty() && Build.VERSION.SDK_INT >= 28 && getContext().getSystemService(android.app.ActivityManager.class).isBackgroundRestricted()) why = "background";
        call.resolve(new JSObject().put("why", why));
    }

    @PluginMethod
    public void phoneSettings(PluginCall call) {
        Uri me = Uri.parse("package:" + getContext().getPackageName());
        open(call, Build.VERSION.SDK_INT >= 26 && !"app".equals(call.getString("what"))
            ? new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())
            : new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me));
    }

    // ---- drobne sterowanie telefonem
    @PluginMethod
    public void volume(PluginCall call) {
        getContext().getSystemService(android.media.AudioManager.class).adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC,
            call.getInt("step", 1) > 0 ? android.media.AudioManager.ADJUST_RAISE : android.media.AudioManager.ADJUST_LOWER, android.media.AudioManager.FLAG_SHOW_UI);
        call.resolve();
    }

    @PluginMethod
    public void torch(PluginCall call) {
        try {
            android.hardware.camera2.CameraManager m = getContext().getSystemService(android.hardware.camera2.CameraManager.class);
            for (String id : m.getCameraIdList()) if (Boolean.TRUE.equals(m.getCameraCharacteristics(id).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE))) {
                m.setTorchMode(id, Boolean.TRUE.equals(call.getBoolean("on", true))); call.resolve(); return;
            }
            call.reject("Ten telefon nie ma latarki.");
        } catch (android.hardware.camera2.CameraAccessException | RuntimeException e) { call.reject("Latarka jest teraz zajęta przez aparat."); }
    }

    // Strona sama nie wysunie klawiatury bez dotknięcia, a z widżetu dotknięcia na stronie nie ma.
    // ---- małe okno rozmowy
    @PluginMethod
    public void closeTalk(PluginCall call) {
        call.resolve();
        if (getActivity() instanceof TalkActivity) getActivity().finish();
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        getActivity().startActivity(new Intent(getContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        closeTalk(call);
    }

    @PluginMethod
    public void keyboard(PluginCall call) {
        android.webkit.WebView w = getBridge().getWebView();
        w.postDelayed(() -> {
            w.requestFocus();
            getContext().getSystemService(android.view.inputmethod.InputMethodManager.class).showSoftInput(w, 0);
            call.resolve();
        }, 250);
    }

    // ---- lokalizacja: adres z systemu i gotowy SMS, który wysyła użytkownik
    // Współrzędne zapisanego adresu domu albo pracy.
    @PluginMethod
    public void findAddress(PluginCall call) {
        final String text = call.getString("address", "");
        new Thread(() -> {
            JSObject out = new JSObject().put("found", false);
            try {
                java.util.List<android.location.Address> a = android.location.Geocoder.isPresent() ? new android.location.Geocoder(getContext(), new Locale("pl", "PL")).getFromLocationName(text, 1) : null;
                if (a != null && !a.isEmpty()) out.put("found", true).put("lat", a.get(0).getLatitude()).put("lon", a.get(0).getLongitude());
            } catch (Exception e) { android.util.Log.w("Miko", "adres: " + e.getClass().getSimpleName()); }
            call.resolve(out);
        }).start();
    }

    @PluginMethod
    public void address(PluginCall call) {
        final double lat = call.getDouble("lat", 0.0), lon = call.getDouble("lon", 0.0);
        new Thread(() -> {
            String line = "";
            try {
                java.util.List<android.location.Address> a = android.location.Geocoder.isPresent() ? new android.location.Geocoder(getContext(), new Locale("pl", "PL")).getFromLocation(lat, lon, 1) : null;
                if (a != null && !a.isEmpty() && a.get(0).getAddressLine(0) != null) line = a.get(0).getAddressLine(0);
            } catch (java.io.IOException | IllegalArgumentException e) { /* bez internetu zostają współrzędne */ }
            call.resolve(new JSObject().put("address", line));
        }).start();
    }

    @PluginMethod
    public void sms(PluginCall call) {
        try { getActivity().startActivity(new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", call.getString("number", ""), null)).putExtra("sms_body", call.getString("body", ""))); call.resolve(); }
        catch (ActivityNotFoundException e) { call.reject("W tym telefonie nie ma aplikacji do SMS-ów."); }
    }

    // ---- kontakty i telefon
    @PluginMethod
    public void contacts(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) requestPermissionForAlias("contacts", call, "contactsAnswer");
        else readContacts(call);
    }

    @PermissionCallback
    private void contactsAnswer(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) readContacts(call);
        else call.reject("Bez zgody na kontakty nie znajdę numeru. Włącz ją dla Mika w ustawieniach telefonu.");
    }

    private void readContacts(PluginCall call) {
        String[] columns = { Phone.DISPLAY_NAME, Phone.NUMBER, Phone.TYPE, Phone.LABEL };
        JSArray list = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(Phone.CONTENT_URI, columns, null, null, Phone.IS_SUPER_PRIMARY + " DESC, " + Phone.DISPLAY_NAME + " ASC")) {
            while (c != null && c.moveToNext() && list.length() < 5000) {
                if (c.getString(0) == null || c.getString(1) == null) continue;
                list.put(new JSObject().put("name", c.getString(0)).put("number", c.getString(1)).put("kind", Phone.getTypeLabel(getContext().getResources(), c.getInt(2), c.getString(3)).toString().toLowerCase(Locale.getDefault())));
            }
            call.resolve(new JSObject().put("contacts", list));
        } catch (RuntimeException e) { call.reject("Nie udało się odczytać kontaktów."); }
    }

    @PluginMethod
    public void birthdays(PluginCall call) {
        if (getPermissionState("contacts") != PermissionState.GRANTED) requestPermissionForAlias("contacts", call, "birthdaysAnswer");
        else readBirthdays(call);
    }

    @PermissionCallback
    private void birthdaysAnswer(PluginCall call) {
        if (getPermissionState("contacts") == PermissionState.GRANTED) readBirthdays(call);
        else call.reject("Bez zgody na kontakty nie odczytam urodzin. Włącz ją dla Mika w ustawieniach telefonu.");
    }

    private void readBirthdays(PluginCall call) {
        JSArray list = new JSArray();
        String where = ContactsContract.Data.MIMETYPE + "=? AND " + Event.TYPE + "=" + Event.TYPE_BIRTHDAY;
        try (Cursor c = getContext().getContentResolver().query(ContactsContract.Data.CONTENT_URI, new String[] { ContactsContract.Data.DISPLAY_NAME, Event.START_DATE }, where, new String[] { Event.CONTENT_ITEM_TYPE }, null)) {
            while (c != null && c.moveToNext() && list.length() < 2000) if (c.getString(0) != null && c.getString(1) != null) list.put(new JSObject().put("name", c.getString(0)).put("date", c.getString(1)));
            call.resolve(new JSObject().put("people", list));
        } catch (RuntimeException e) { call.reject("Nie udało się odczytać urodzin z kontaktów."); }
    }

    // Systemowe okno wyboru: oddaje jeden kontakt, bez zgody na całą książkę.
    @PluginMethod
    public void pickContact(PluginCall call) {
        try { startActivityForResult(call, new Intent(Intent.ACTION_PICK, Phone.CONTENT_URI), "contactPicked"); }
        catch (ActivityNotFoundException e) { call.reject("W tym telefonie nie ma aplikacji z kontaktami."); }
    }

    @ActivityCallback
    private void contactPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null) { call.resolve(new JSObject()); return; }
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { Phone.DISPLAY_NAME, Phone.NUMBER }, null, null, null)) {
            if (c != null && c.moveToFirst()) call.resolve(new JSObject().put("name", c.getString(0)).put("number", c.getString(1)));
            else call.resolve(new JSObject());
        } catch (RuntimeException e) { call.reject("Nie udało się odczytać kontaktu."); }
    }

    @PluginMethod
    public void call(PluginCall call) {
        if (getPermissionState("phone") != PermissionState.GRANTED) requestPermissionForAlias("phone", call, "phoneAnswer");
        else dial(call, true);
    }

    @PermissionCallback
    private void phoneAnswer(PluginCall call) { dial(call, getPermissionState("phone") == PermissionState.GRANTED); }

    // Bez zgody, a także przy numerach alarmowych, otwiera klawiaturę z wpisanym numerem.
    private void dial(PluginCall call, boolean direct) {
        String number = call.getString("number", "");
        if (number.isEmpty()) { call.reject("Brakuje numeru."); return; }
        Uri uri = Uri.fromParts("tel", number, null);
        try { getActivity().startActivity(new Intent(direct && number.length() > 3 ? Intent.ACTION_CALL : Intent.ACTION_DIAL, uri)); call.resolve(); }
        catch (ActivityNotFoundException | SecurityException e) {
            try { getActivity().startActivity(new Intent(Intent.ACTION_DIAL, uri)); call.resolve(); }
            catch (ActivityNotFoundException x) { call.reject("To urządzenie nie umie dzwonić."); }
        }
    }

    // ---- lista zakupów dla kogoś: systemowe okno z osobami i komunikatorami, schowek tylko po dotknięciu „Wklej listę”
    @PluginMethod
    public void shareText(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, call.getString("text", ""));
        try { getActivity().startActivity(Intent.createChooser(i, null)); call.resolve(); }
        catch (ActivityNotFoundException e) { call.reject("W tym telefonie nie ma aplikacji do wysyłania."); }
    }

    @PluginMethod
    public void clipboard(PluginCall call) {
        android.content.ClipboardManager m = (android.content.ClipboardManager) getContext().getSystemService(android.content.Context.CLIPBOARD_SERVICE);
        android.content.ClipData d = m == null ? null : m.getPrimaryClip();
        CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).coerceToText(getContext());
        call.resolve(new JSObject().put("text", t == null ? "" : t.toString()));
    }

    // ---- pliki: dokumenty Word i kopia zapasowa
    private File outFile(PluginCall call) {
        File dir = new File(getContext().getCacheDir(), "wyjscie"); dir.mkdirs();
        String name = call.getString("name", "plik").replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", " ").trim();
        return new File(dir, name.isEmpty() || name.startsWith(".") ? "plik" : name);
    }

    @PluginMethod
    public void fileWrite(PluginCall call) {
        File f = outFile(call); boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
        if (!append) { File[] old = f.getParentFile().listFiles(); if (old != null) for (File o : old) if (System.currentTimeMillis() - o.lastModified() > 86400000L) o.delete(); }
        try (FileOutputStream out = new FileOutputStream(f, append)) { out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT)); call.resolve(); }
        catch (IOException | IllegalArgumentException e) { call.reject("Nie udało się przygotować pliku. Sprawdź, czy w telefonie jest miejsce."); }
    }

    @PluginMethod
    public void fileOut(PluginCall call) {
        File f = outFile(call); String mime = call.getString("mime", "application/octet-stream"), action = call.getString("action", "save");
        if (!f.exists()) { call.reject("Nie znalazłem pliku."); return; }
        try {
            if ("save".equals(action)) {
                startActivityForResult(call, new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, f.getName()), "fileSaved");
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = "open".equals(action) ? new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime) : new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
            i.setClipData(ClipData.newRawUri(f.getName(), uri));
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | ("open".equals(action) ? Intent.FLAG_GRANT_WRITE_URI_PERMISSION : 0));
            getActivity().startActivity("open".equals(action) ? i : Intent.createChooser(i, f.getName()));
            call.resolve(new JSObject().put("done", true));
        } catch (ActivityNotFoundException e) { call.reject("Nie masz aplikacji, która otwiera takie pliki. Użyj „Zapisz” albo zainstaluj Dokumenty Google."); }
    }

    @ActivityCallback
    private void fileSaved(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri to = result.getData() == null ? null : result.getData().getData();
        if (to == null) { call.resolve(new JSObject().put("done", false)); return; }
        try (InputStream in = new FileInputStream(outFile(call)); OutputStream out = getContext().getContentResolver().openOutputStream(to, "w")) {
            byte[] b = new byte[65536]; for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n);
            call.resolve(new JSObject().put("done", true));
        } catch (IOException | RuntimeException e) { call.reject("Nie udało się zapisać pliku."); }
    }

    // ---- nowe spotkanie w kalendarzu telefonu
    private final ArrayList<Long> added = new ArrayList<>(); // cofnąć można tylko to, co dodał Miko od uruchomienia

    @PluginMethod
    public void calendarAdd(PluginCall call) {
        if (getPermissionState("calendarWrite") != PermissionState.GRANTED) requestPermissionForAlias("calendarWrite", call, "calendarWriteAnswer");
        else addEvent(call);
    }

    @PermissionCallback
    private void calendarWriteAnswer(PluginCall call) {
        if (getPermissionState("calendarWrite") == PermissionState.GRANTED) addEvent(call);
        else call.reject("Bez zgody na kalendarz nie mogę dodać spotkania. Włącz ją dla Mika w ustawieniach telefonu.");
    }

    private void addEvent(PluginCall call) {
        long start = call.getLong("start", 0L), end = call.getLong("end", 0L);
        boolean allDay = Boolean.TRUE.equals(call.getBoolean("allDay", false));
        try {
            // Najpierw główny kalendarz konta Google, potem dowolny, w którym wolno zapisywać.
            long calendar = -1; String name = ""; int best = -1;
            String[] columns = { Calendars._ID, Calendars.CALENDAR_DISPLAY_NAME, Calendars.ACCOUNT_TYPE, Calendars.IS_PRIMARY, Calendars.ACCOUNT_NAME, Calendars.OWNER_ACCOUNT };
            try (Cursor c = getContext().getContentResolver().query(Calendars.CONTENT_URI, columns,
                Calendars.CALENDAR_ACCESS_LEVEL + " >= " + Calendars.CAL_ACCESS_CONTRIBUTOR + " AND " + Calendars.VISIBLE + " = 1", null, Calendars._ID + " ASC")) {
                while (c != null && c.moveToNext()) {
                    boolean own = c.getInt(3) == 1 || (c.getString(4) != null && c.getString(4).equals(c.getString(5)));
                    int score = ("com.google".equals(c.getString(2)) ? 2 : 0) + (own ? 1 : 0);
                    if (score > best) { best = score; calendar = c.getLong(0); name = c.getString(1); }
                }
            }
            if (calendar < 0) { call.reject("W telefonie nie ma kalendarza, w którym mogę zapisywać. Dodaj konto Google w ustawieniach telefonu."); return; }
            StringBuilder clash = new StringBuilder();
            if (!allDay) {
                Uri span = Instances.CONTENT_URI.buildUpon().appendPath(String.valueOf(start + 1)).appendPath(String.valueOf(end - 1)).build();
                try (Cursor c = getContext().getContentResolver().query(span, new String[] { Instances.TITLE }, Instances.VISIBLE + " = 1 AND " + Instances.ALL_DAY + " = 0", null, Instances.BEGIN + " ASC")) {
                    for (int i = 0; c != null && c.moveToNext() && i < 2; i++) clash.append(i == 0 ? "" : ", ").append(c.getString(0) == null || c.getString(0).isEmpty() ? "wydarzenie bez tytułu" : c.getString(0));
                }
            }
            ContentValues v = new ContentValues();
            v.put(Events.CALENDAR_ID, calendar); v.put(Events.TITLE, call.getString("title", ""));
            v.put(Events.DTSTART, start);
            String rule = call.getString("rule", ""); // cykliczne: Android chce długości zamiast końca
            if (rule.isEmpty()) v.put(Events.DTEND, end);
            else { v.put(Events.RRULE, rule); v.put(Events.DURATION, allDay ? "P1D" : "P" + (end - start) / 1000 + "S"); }
            v.put(Events.ALL_DAY, allDay ? 1 : 0);
            v.put(Events.EVENT_TIMEZONE, allDay ? "UTC" : call.getString("zone", java.util.TimeZone.getDefault().getID()));
            if (!call.getString("place", "").isEmpty()) v.put(Events.EVENT_LOCATION, call.getString("place"));
            Uri made = getContext().getContentResolver().insert(Events.CONTENT_URI, v);
            if (made == null) { call.reject("Kalendarz nie przyjął spotkania."); return; }
            long id = ContentUris.parseId(made); added.add(id);
            if (!allDay && Boolean.TRUE.equals(call.getBoolean("alert", true))) try {
                ContentValues r = new ContentValues(); r.put(Reminders.EVENT_ID, id); r.put(Reminders.MINUTES, 30); r.put(Reminders.METHOD, Reminders.METHOD_ALERT);
                getContext().getContentResolver().insert(Reminders.CONTENT_URI, r);
            } catch (RuntimeException e) { /* spotkanie jest zapisane, brakuje tylko powiadomienia */ }
            call.resolve(new JSObject().put("id", id).put("calendar", name).put("clash", clash.toString()));
            MikoWidget.refreshSoon(getContext());
        } catch (RuntimeException e) { call.reject("Nie udało się zapisać spotkania w kalendarzu telefonu."); }
    }

    @PluginMethod
    public void calendarUndo(PluginCall call) {
        Long id = call.getLong("id");
        if (id == null || !added.remove(id)) { call.reject("Nie znam tego spotkania."); return; }
        try { getContext().getContentResolver().delete(ContentUris.withAppendedId(Events.CONTENT_URI, id), null, null); call.resolve(); MikoWidget.refreshSoon(getContext()); }
        catch (RuntimeException e) { call.reject("Nie udało się usunąć spotkania."); }
    }

    @Override
    protected void handleOnDestroy() {
        dropRecognizer();
        if (tts != null) tts.shutdown();
    }
}
