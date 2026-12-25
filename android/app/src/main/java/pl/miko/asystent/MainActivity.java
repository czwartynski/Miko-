package pl.miko.asystent;

import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(AssistantPlugin.class);
        super.onCreate(state);
        // Gdy telefon z braku pamięci zamknie samą stronę, otwieram ją na nowo, zamiast wyłączać całą aplikację.
        getBridge().addWebViewListener(new WebViewListener() {
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) { if (!isFinishing() && !isDestroyed()) recreate(); return true; }
        });
    }

    // Telefonowi kończy się pamięć albo Miko zniknął z ekranu: strona oddaje to, co może wczytać ponownie.
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level < TRIM_MEMORY_BACKGROUND || getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().triggerWindowJSEvent("miko-pamiec");
    }
}
