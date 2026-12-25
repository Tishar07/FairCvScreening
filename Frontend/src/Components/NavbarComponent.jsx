import {
  Navbar,
  Container,
  Nav,
  NavDropdown,
} from "react-bootstrap";
import "bootstrap-icons/font/bootstrap-icons.css";
import { NavLink, useNavigate } from "react-router-dom";
import "../Style/navbar.css";
import ThemisLogo from "../Assets/ThemisLogo.png";
import { useTheme } from "../Hooks/useTheme";
import { useLanguage } from "../Hooks/useLanguage";
import { useAuth } from "../Hooks/useAuth";

function NavbarComponent({ sticky = "top", fixed }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const { language, languageInfo, languages, setLanguage, t } = useLanguage();
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = () => {
    logout();
    navigate("/Auth", { replace: true });
  };

  return (
    <Navbar
      expand="lg"
      className="shadow-lg py-3 modern-navbar"
      variant={theme}
      sticky={sticky}
      {...(fixed ? { fixed } : {})}
    >
      <Container>
        {/* Logo */}
        <Navbar.Brand as={NavLink} to="/" className="fw-bold fs-4 d-flex align-items-center navbar-brand-custom">
          <div className="logo-circle me-2">
            <img src={ThemisLogo} alt="ThemisCV" width={45} height={45} />
          </div>
          ThemisCV
        </Navbar.Brand>

        <Navbar.Toggle aria-controls="main-navbar" />

        <Navbar.Collapse id="main-navbar">
          <Nav className="mx-auto gap-2">
            <Nav.Link as={NavLink} to="/" end className="nav-item-custom">
              <i className="bi bi-grid me-2"></i>
              {t("nav.dashboard")}
            </Nav.Link>

            <Nav.Link as={NavLink} to="/ReviewCV" end className="nav-item-custom">
              <i className="bi bi-file-earmark-text me-2"></i>
              {t("nav.reviewCvs")}
            </Nav.Link>

            <NavDropdown
              title={
                <>
                  <i className="bi bi-briefcase me-2"></i>
                  {t("nav.jobProcessing")}
                </>
              }
              id="job-dropdown"
              menuVariant={theme}
              className="nav-dropdown-custom"
            >
              <NavDropdown.Item as={NavLink} to="/ManageJob" end>
                <i className="bi bi-plus-circle me-2"></i>
                {t("nav.jobOpenings")}
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageApplications" end>
                <i className="bi bi-people me-2"></i>
                {t("nav.applications")}
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageSkills" end>
                <i className="bi bi-award me-2"></i>
                {t("nav.skills")}
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageDepartments" end>
                <i className="bi bi-building me-2"></i>
                {t("nav.departments")}
              </NavDropdown.Item>

              <NavDropdown.Divider />

              <NavDropdown.Item as={NavLink} to="/AuditLog" end>
                <i className="bi bi-clock-history me-2"></i>
                {t("nav.auditLog")}
              </NavDropdown.Item>
            </NavDropdown>
          </Nav>

          {/* Right Side */}
          <div className="navbar-utility-row d-flex align-items-center gap-3">
            <NavDropdown
              align={{ lg: "end" }}
              id="language-dropdown"
              menuVariant={theme}
              className="language-dropdown"
              title={
                <span
                  className="lang-toggle-btn d-inline-flex align-items-center gap-2"
                  aria-label={`${t("nav.selectLanguage")}: ${languageInfo.nativeName}`}
                  title={`${t("nav.selectLanguage")} (${t("nav.languageMenuHint")})`}
                >
                  <i className="bi bi-translate" aria-hidden="true"></i>
                  <span className="lang-toggle-code d-none d-lg-inline">
                    {languageInfo.shortLabel}
                  </span>
                  <span className="lang-toggle-full d-inline d-lg-none text-truncate">
                    {languageInfo.nativeName}
                  </span>
                  <i
                    className="bi bi-chevron-down lang-toggle-chevron d-inline d-lg-none ms-auto"
                    aria-hidden="true"
                  ></i>
                </span>
              }
            >
              <NavDropdown.Header className="small">
                <div className="fw-semibold text-body">{t("nav.selectLanguage")}</div>
                <div className="text-body-secondary">{t("nav.languageMenuHint")}</div>
              </NavDropdown.Header>
              <NavDropdown.Divider />
              {languages.map((langOption) => {
                const isActive = langOption.code === language;
                return (
                  <NavDropdown.Item
                    key={langOption.code}
                    as="button"
                    type="button"
                    active={isActive}
                    onClick={() => setLanguage(langOption.code)}
                    className="language-option-item d-flex align-items-center justify-content-between gap-3"
                  >
                    <span className="text-start">
                      <span className="fw-semibold">{langOption.nativeName}</span>
                      {langOption.nativeName !== langOption.name && (
                        <span className="small opacity-75 ms-1">({langOption.name})</span>
                      )}
                    </span>
                    {isActive && <i className="bi bi-check2 flex-shrink-0" aria-hidden="true"></i>}
                  </NavDropdown.Item>
                );
              })}
            </NavDropdown>

            <div className="navbar-icon-actions d-flex align-items-center gap-3 flex-shrink-0">
              <button
                type="button"
                className="theme-toggle-btn flex-shrink-0"
                onClick={toggleTheme}
                aria-label={isDark ? t("nav.switchToLight") : t("nav.switchToDark")}
                title={isDark ? t("nav.switchToLight") : t("nav.switchToDark")}
              >
                <i className={`bi ${isDark ? "bi-sun-fill" : "bi-moon-stars-fill"}`} aria-hidden="true"></i>
              </button>

              {isAuthenticated ? (
                <NavDropdown
                  align="end"
                  id="account-dropdown"
                  menuVariant={theme}
                  className="account-dropdown flex-shrink-0"
                  title={
                    <span
                      className="profile-avatar d-inline-flex align-items-center justify-content-center"
                      aria-label={t("nav.accountMenu")}
                    >
                      <i className="bi bi-person-fill" aria-hidden="true"></i>
                    </span>
                  }
                >
                  <NavDropdown.Header>
                    <div className="fw-semibold text-body">
                      {user?.username || t("nav.signedInUser")}
                    </div>
                    {user?.email && (
                      <div className="small text-body-secondary">{user.email}</div>
                    )}
                  </NavDropdown.Header>
                  <NavDropdown.Divider />
                  <NavDropdown.Item as="button" type="button" onClick={handleSignOut}>
                    <i className="bi bi-box-arrow-right me-2" aria-hidden="true"></i>
                    {t("nav.signOut")}
                  </NavDropdown.Item>
                </NavDropdown>
              ) : (
                <div className="profile-avatar flex-shrink-0">
                  <Nav.Link as={NavLink} to="/Auth" end aria-label={t("nav.accountSignIn")}>
                    <i className="bi bi-person-fill" aria-hidden="true"></i>
                  </Nav.Link>
                </div>
              )}
            </div>
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

export default NavbarComponent;
