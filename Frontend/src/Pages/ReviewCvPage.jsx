import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Button,
    Collapse,
    Offcanvas,
    Tooltip,
    OverlayTrigger
} from "react-bootstrap";
import {
    CaretRight,
    CaretLeft
} from "react-bootstrap-icons";

import NavbarComponent from "../Components/NavbarComponent";
import ChatSideBarComponent from "../Components/ChatSideBarComponent";
import ChatComponent from "../Components/ChatComponent";
import { useLanguage } from "../Hooks/useLanguage";

import "../Style/sidebarChat.css";

const MOBILE_MEDIA_QUERY = "(max-width: 768px)";

function ReviewCVPage() {
    const { t } = useLanguage();
    const [open, setOpen] = useState(true);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== "undefined"
            ? window.matchMedia(MOBILE_MEDIA_QUERY).matches
            : false
    );
    const [searchParams, setSearchParams] = useSearchParams();

    useEffect(() => {
        if (typeof window === "undefined") {
            return;
        }
        const mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY);
        const handleChange = (event) => {
            setIsMobile(event.matches);
            if (!event.matches) {
                setMobileDrawerOpen(false);
            }
        };

        mediaQuery.addEventListener("change", handleChange);
        return () => mediaQuery.removeEventListener("change", handleChange);
    }, []);

    const rawConversationParam = searchParams.get("conversation");
    const parsedId = rawConversationParam ? Number(rawConversationParam) : null;
    const activeConversationId =
        parsedId && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

    const handleSelectConversation = (conversationId) => {
        if (!conversationId) {
            setSearchParams({});
        } else {
            setSearchParams({ conversation: String(conversationId) });
        }
        setMobileDrawerOpen(false);
    };

    const handleNewChat = () => {
        setSearchParams({});
        setMobileDrawerOpen(false);
    };

    const handleConversationCreated = (conversation) => {
        if (conversation?.id) {
            setSearchParams(
                { conversation: String(conversation.id) },
                { replace: true }
            );
        }
    };

    return (
        <div className="review-cv-page">
            {/* Navbar */}
            <div className="review-navbar">
                <NavbarComponent />
            </div>

            {/* Everything below navbar */}
            <div className="review-cv-content">
                {/* Desktop Inline Sidebar */}
                {!isMobile && (
                    <div className="chat-sidebar-section">
                        <div
                            className="sidebar-toggle"
                            style={{ justifyContent: open ? "flex-end" : "center" }}
                        >
                            <OverlayTrigger
                                placement="bottom"
                                overlay={
                                    <Tooltip id="tooltip-chatSide">
                                        {open ? t("review.collapseSidebar") : t("review.expandSidebar")}
                                    </Tooltip>
                                }
                            >
                                <Button
                                    variant="outline-secondary"
                                    onClick={() => setOpen(!open)}
                                    aria-expanded={open}
                                    aria-label={open ? t("review.collapseSidebar") : t("review.expandSidebar")}
                                    className="sidebar-toggle-button d-flex align-items-center justify-content-center"
                                >
                                    {open ? (
                                        <CaretLeft size={18} aria-hidden="true" />
                                    ) : (
                                        <CaretRight size={18} aria-hidden="true" />
                                    )}
                                </Button>
                            </OverlayTrigger>
                        </div>

                        <Collapse in={open} dimension="width">
                            <div id="chat-sidebar">
                                <div className="chat-sidebar-container">
                                    <ChatSideBarComponent
                                        activeConversationId={activeConversationId}
                                        onSelectConversation={handleSelectConversation}
                                        onNewChat={handleNewChat}
                                    />
                                </div>
                            </div>
                        </Collapse>
                    </div>
                )}

                {/* Mobile Overlay Drawer */}
                {isMobile && (
                    <Offcanvas
                        id="mobile-chat-sidebar"
                        show={mobileDrawerOpen}
                        onHide={() => setMobileDrawerOpen(false)}
                        placement="start"
                        className="chat-mobile-offcanvas"
                    >
                        <Offcanvas.Header closeButton className="chat-mobile-offcanvas-header">
                            <Offcanvas.Title className="fs-6 fw-semibold">
                                {t("review.conversations")}
                            </Offcanvas.Title>
                        </Offcanvas.Header>
                        <Offcanvas.Body className="p-2 d-flex flex-column min-h-0">
                            <ChatSideBarComponent
                                activeConversationId={activeConversationId}
                                onSelectConversation={handleSelectConversation}
                                onNewChat={handleNewChat}
                            />
                        </Offcanvas.Body>
                    </Offcanvas>
                )}

                {/* Chat */}
                <div className="chat-container">
                    <ChatComponent
                        activeConversationId={activeConversationId}
                        onConversationCreated={handleConversationCreated}
                        isMobile={isMobile}
                        mobileSidebarOpen={mobileDrawerOpen}
                        onOpenMobileSidebar={() => setMobileDrawerOpen(true)}
                        onNewChat={handleNewChat}
                    />
                </div>
            </div>
        </div>
    );
}

export default ReviewCVPage;
