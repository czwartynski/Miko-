package pl.miko.asystent;

import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// Małe okno rozmowy nad ekranem głównym: otwiera je mikrofon na widżecie. Ta sama strona co w aplikacji, tylko w skróconym widoku.
public class TalkActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(AssistantPlugin.class);
        super.onCreate(state);
    }

    @Override
    public void setTheme(int id) { super.setTheme(R.style.TalkTheme); } // Capacitor narzuca swój, nieprzezroczysty

    @Override
    protected void load() {
        super.load();
        getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);
        getBridge().getWebView().loadUrl(getBridge().getLocalUrl() + "/?talk=1");
    }

    @Override
    public void onStop() {
        super.onStop();
        if (!isChangingConfigurations()) finish(); // bez mikrofonu w tle
    }
}
