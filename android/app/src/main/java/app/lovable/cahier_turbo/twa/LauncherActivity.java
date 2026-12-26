package app.lovable.cahier_turbo.twa;

import android.net.Uri;

public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    /** Un lien ouvert depuis une autre appli dit aussi au site s'il s'agit de la version du Play Store. */
    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl();
        if (!url.isHierarchical() || url.getQueryParameter("src") != null) return url;
        return url.buildUpon().appendQueryParameter("src", getString(R.string.canal)).build();
    }
}
