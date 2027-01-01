package pl.miko.asystent;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Pattern;

// Pobiera nowe wydanie z GitHuba i przekazuje je instalatorowi Androida. Podpis sprawdza system: plik z innym podpisem nie zastąpi Mika.
public class Updater extends BroadcastReceiver {
    interface Listener { void progress(int percent); void confirm(Intent screen); void failed(String why); }
    private static final Pattern OURS = Pattern.compile("https://github\\.com/czwartynski/Miko-/releases/download/[\\w.-]+/[\\w.-]+\\.apk");
    private static final long MAX = 300L << 20;
    static volatile Listener listener;

    static boolean ours(String url) { return url != null && OURS.matcher(url).matches() && !url.contains(".."); }
    static boolean allowed(Context c) { return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls(); }
    static File file(Context c) { return new File(c.getCacheDir(), "miko-nowa-wersja.apk"); }

    static void run(Context c, String url) throws Exception {
        File f = file(c);
        try { download(url, f); check(c, f); install(c, f); } finally { if (!f.delete() && f.exists()) android.util.Log.w("Miko", "nie usunięto pliku aktualizacji"); }
    }

    private static void download(String url, File to) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(15000); h.setReadTimeout(20000); h.setRequestProperty("User-Agent", "Miko");
            if (h.getResponseCode() != 200) throw new IOException("Serwer z plikiem odpowiedział błędem " + h.getResponseCode() + ".");
            long size = Build.VERSION.SDK_INT >= 24 ? h.getContentLengthLong() : h.getContentLength(), done = 0; int shown = -1;
            try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(to)) {
                byte[] b = new byte[65536];
                for (int n; (n = in.read(b)) > 0;) {
                    out.write(b, 0, n); done += n; if (done > MAX) throw new IOException("Plik jest za duży.");
                    int p = size > 0 ? (int) (done * 100 / size) : 0; Listener l = listener; if (p != shown && l != null) l.progress(shown = p);
                }
            }
            if (size > 0 && done != size) throw new IOException("Pobieranie zostało przerwane.");
        } finally { h.disconnect(); }
    }

    @SuppressWarnings("deprecation")
    static void check(Context c, File f) throws IOException, PackageManager.NameNotFoundException {
        PackageManager pm = c.getPackageManager(); PackageInfo now = pm.getPackageInfo(c.getPackageName(), 0), next = pm.getPackageArchiveInfo(f.getPath(), 0);
        if (next == null || !c.getPackageName().equals(next.packageName)) throw new IOException("Pobrany plik jest uszkodzony.");
        if (next.versionCode <= now.versionCode) throw new IOException("Masz już tę wersję.");
    }

    private static void install(Context c, File f) throws IOException {
        PackageInstaller installer = c.getPackageManager().getPackageInstaller(); PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName()); p.setSize(f.length());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED); // od drugiej aktualizacji telefon może nie pytać
        int id = installer.createSession(p); boolean sent = false;
        try (PackageInstaller.Session s = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("miko", 0, f.length())) { byte[] b = new byte[65536]; for (int n; (n = in.read(b)) > 0;) out.write(b, 0, n); s.fsync(out); }
            c.getSharedPreferences("update", Context.MODE_PRIVATE).edit().putBoolean("installing", true).commit(); // po instalacji powiem, że gotowe
            PendingIntent done = PendingIntent.getBroadcast(c, id, new Intent(c, Updater.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)); // system dopisuje wynik
            s.commit(done.getIntentSender()); sent = true;
        } finally { if (!sent) installer.abandonSession(id); }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context c, Intent i) {
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE); Listener l = listener;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) { Intent screen = i.getParcelableExtra(Intent.EXTRA_INTENT); if (screen != null && l != null) l.confirm(screen); return; }
        if (status == PackageInstaller.STATUS_SUCCESS) return;
        c.getSharedPreferences("update", Context.MODE_PRIVATE).edit().remove("installing").apply();
        if (l != null) l.failed(reason(status));
    }

    static String reason(int status) {
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_ABORTED: return "Aktualizacja anulowana.";
            case PackageInstaller.STATUS_FAILURE_STORAGE: return "W telefonie brakuje miejsca na aktualizację.";
            case PackageInstaller.STATUS_FAILURE_BLOCKED: return "Telefon zablokował instalację.";
            case PackageInstaller.STATUS_FAILURE_CONFLICT: return "Ta wersja ma inny podpis niż zainstalowana, więc telefon jej nie przyjął.";
            default: return "Telefon nie przyjął aktualizacji.";
        }
    }
}
