import LoginPageClient from "./LoginPageClient";
import { getLogoSettingsPublic } from "@/app/services/logoService";
import { getNavbarVariantTestPublicServer } from "@/app/services/navbarVariantTestPublicService";
import NavbarVariantTestBar from "@/app/components/navbar/NavbarVariantTestBar";
import { DEFAULT_LOGO_ALT } from "@/lib/storeIdentity";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const [branding, navbarConfig] = await Promise.all([
    getLogoSettingsPublic(),
    getNavbarVariantTestPublicServer(),
  ]);
  const logoUrl = branding?.logoUrl?.trim() || null;
  const logoAlt = branding?.altText?.trim() || DEFAULT_LOGO_ALT;
  const showNavbar =
    navbarConfig != null && navbarConfig.showOnStorefront !== false;

  return (
    <>
      {showNavbar && (
        <NavbarVariantTestBar
          config={navbarConfig}
          serverBootstrapLogo={{ logoUrl, logoAlt }}
        />
      )}
      <LoginPageClient
        logoSrc={logoUrl}
        logoAlt={logoAlt}
        showLogo={!showNavbar}
      />
    </>
  );
}
