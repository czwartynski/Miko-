package pl.miko.asystent;

import static org.junit.Assert.*;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, application = android.app.Application.class)
public class UpdaterTest {
    private final Context c = RuntimeEnvironment.getApplication(); private String why; private Intent screen;
    @After public void end() { Updater.listener = null; }

    @Test public void tylkoNaszePliki() {
        assertTrue(Updater.ours("https://github.com/czwartynski/Miko-/releases/download/v1.27.0/Miko-1.27.0.apk"));
        for (String u : new String[] { null, "", "http://github.com/czwartynski/Miko-/releases/download/v1/Miko.apk", "https://github.com/ktos/Miko-/releases/download/v1/Miko.apk", "https://github.com/czwartynski/Miko-/releases/download/v1/../../x/Miko.apk", "https://github.com/czwartynski/Miko-/releases/download/v1/Miko.exe", "https://zly.example/?https://github.com/czwartynski/Miko-/releases/download/v1/Miko.apk" }) assertFalse(u, Updater.ours(u));
    }

    @Test public void uszkodzonyPlikNieTrafiaDoInstalacji() throws Exception {
        File f = Updater.file(c); try (FileOutputStream o = new FileOutputStream(f)) { o.write(new byte[] { 1, 2, 3 }); }
        try { Updater.check(c, f); fail(); } catch (IOException e) { assertTrue(e.getMessage().contains("uszkodzony")); }
    }

    @Test public void wynikInstalacji() {
        Updater.listener = new Updater.Listener() { public void progress(int p) { } public void confirm(Intent i) { screen = i; } public void failed(String w) { why = w; } };
        Intent ask = new Intent("pytanie"); new Updater().onReceive(c, new Intent().putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_PENDING_USER_ACTION).putExtra(Intent.EXTRA_INTENT, ask)); assertEquals("pytanie", screen.getAction()); assertNull(why);
        new Updater().onReceive(c, new Intent().putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE_ABORTED)); assertEquals("Aktualizacja anulowana.", why);
    }
}
