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
import { useAuth } from "../Hooks/useAuth";

function NavbarComponent({ sticky = "top", fixed }) {
  const { theme, isDark, toggleTheme } = useTheme();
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
              Dashboard
            </Nav.Link>

            <Nav.Link as={NavLink} to="/ReviewCV" end className="nav-item-custom">
              <i className="bi bi-file-earmark-text me-2"></i>
              Review CVs
            </Nav.Link>

            <NavDropdown
              title={
                <>
                  <i className="bi bi-briefcase me-2"></i>
                  Job Processing
                </>
              }
              id="job-dropdown"
              menuVariant={theme}
              className="nav-dropdown-custom"
            >
              <NavDropdown.Item as={NavLink} to="/ManageJob" end>
                <i className="bi bi-plus-circle me-2"></i>
                Job Openings
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageApplications" end>
                <i className="bi bi-people me-2"></i>
                Applications
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageSkills" end>
                <i className="bi bi-award me-2"></i>
                Skills
              </NavDropdown.Item>

              <NavDropdown.Item as={NavLink} to="/ManageDepartments" end>
                <i className="bi bi-building me-2"></i>
                Departments
              </NavDropdown.Item>

              <NavDropdown.Divider />

              <NavDropdown.Item as={NavLink} to="/AuditLog" end>
                <i className="bi bi-clock-history me-2"></i>
                AI Audit &amp; Fairness
              </NavDropdown.Item>
            </NavDropdown>
          </Nav>

          {/* Right Side */}
          <div className="d-flex align-items-center gap-3">
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              <i className={`bi ${isDark ? "bi-sun-fill" : "bi-moon-stars-fill"}`} aria-hidden="true"></i>
            </button>

            {isAuthenticated ? (
              <NavDropdown
                align="end"
                id="account-dropdown"
                menuVariant={theme}
                className="account-dropdown"
                title={
                  <span
                    className="profile-avatar d-inline-flex align-items-center justify-content-center"
                    aria-label="Account menu"
                  >
                    <i className="bi bi-person-fill" aria-hidden="true"></i>
                  </span>
                }
              >
                <NavDropdown.Header>
                  <div className="fw-semibold text-body">
                    {user?.username || "Signed-in user"}
                  </div>
                  {user?.email && (
                    <div className="small text-body-secondary">{user.email}</div>
                  )}
                </NavDropdown.Header>
                <NavDropdown.Divider />
                <NavDropdown.Item as="button" type="button" onClick={handleSignOut}>
                  <i className="bi bi-box-arrow-right me-2" aria-hidden="true"></i>
                  Sign Out
                </NavDropdown.Item>
              </NavDropdown>
            ) : (
              <div className="profile-avatar">
                <Nav.Link as={NavLink} to="/Auth" end aria-label="Account sign in">
                  <i className="bi bi-person-fill" aria-hidden="true"></i>
                </Nav.Link>
              </div>
            )}
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

export default NavbarComponent;
