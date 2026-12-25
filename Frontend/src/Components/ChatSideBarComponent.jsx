import { useState, useEffect, useRef } from "react";
import { Button, Dropdown, Modal, Spinner } from "react-bootstrap";
import { Pen, ThreeDotsVertical, Trash } from "react-bootstrap-icons";
import { toast } from "react-toastify";
import { useTheme } from "../Hooks/useTheme";
import { useLanguage } from "../Hooks/useLanguage";
import { useConversations, useDeleteConversation } from "../Hooks/useChat";

function ChatSideBarComponent({
  activeConversationId = null,
  onSelectConversation,
  onNewChat,
}) {
  const { theme, isDark } = useTheme();
  const { t } = useLanguage();
  const [itemToDelete, setItemToDelete] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const listContainerRef = useRef(null);
  const observerRef = useRef(null);

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useConversations(15);

  const deleteConversationMutation = useDeleteConversation();

  const items = data?.pages.flatMap((page) => page.conversations || []) ?? [];

  useEffect(() => {
    const target = observerRef.current;
    const root = listContainerRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { root: root || null, threshold: 0.1, rootMargin: "60px" }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const handleOpenDelete = (e, item) => {
    e.stopPropagation();
    setItemToDelete(item);
    setShowModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    const deletedId = itemToDelete.id;

    try {
      await deleteConversationMutation.mutateAsync(deletedId);
      if (deletedId === activeConversationId) {
        onNewChat?.();
      }
      toast.success(t("chat.conversationDeleted"));
    } catch (err) {
      toast.error(err?.response?.data?.detail || t("chat.conversationDeleteFailed"));
    } finally {
      setShowModal(false);
      setItemToDelete(null);
    }
  };

  const handleNewChat = () => {
    onNewChat?.();
  };

  return (
    <div className="d-flex flex-column h-100 px-2 pb-2">
      <div className="px-1 pt-1">
        <Button
          variant={isDark ? "outline-light" : "outline-dark"}
          className="w-100 d-flex align-items-center justify-content-center gap-2 rounded-pill py-2"
          onClick={handleNewChat}
        >
          <Pen />
          <span>{t("chat.newChat")}</span>
        </Button>
      </div>

      <div className="d-flex flex-column flex-grow-1 min-h-0 mt-4 px-1">
        <p className="fs-5 fw-bold mb-3 px-1">{t("chat.recent")}</p>

        <div
          ref={listContainerRef}
          className="w-100 pe-1 flex-grow-1"
          style={{
            overflowY: "auto",
            scrollbarWidth: "thin",
          }}
        >
          {isLoading && (
            <div className="d-flex justify-content-center align-items-center gap-2 text-secondary py-3">
              <Spinner animation="border" size="sm" variant={isDark ? "light" : "dark"} />
              <span className="small">{t("chat.loadingChats")}</span>
            </div>
          )}

          {isError && !isLoading && (
            <p className="text-secondary small fst-italic px-1">
              {t("chat.unableToLoadChats")}
            </p>
          )}

          {items.map((item) => {
            const isActive = item.id === activeConversationId;
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectConversation?.(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectConversation?.(item.id);
                  }
                }}
                className={`chat-sidebar-item d-flex align-items-center justify-content-between px-3 py-2 rounded-pill mb-2 ${
                  isActive ? "active" : ""
                }`}
              >
                <span
                  className="fw-medium text-truncate me-2 small flex-grow-1"
                  title={item.title}
                >
                  {item.title}
                </span>

                <Dropdown
                  align="end"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Dropdown.Toggle
                    as="button"
                    type="button"
                    className="chat-sidebar-options-btn btn btn-link text-body p-1 border-0 shadow-none d-flex align-items-center"
                    style={{ textDecoration: "none" }}
                    title={t("chat.chatOptions")}
                    aria-label={t("chat.optionsFor", { title: item.title })}
                  >
                    <ThreeDotsVertical size={14} />
                  </Dropdown.Toggle>

                  <Dropdown.Menu
                    className={`dropdown-menu-${theme} chat-sidebar-dropdown border-0 shadow-lg py-1 px-1 rounded-3`}
                  >
                    <Dropdown.Item
                      onClick={(e) => handleOpenDelete(e, item)}
                      className="d-flex align-items-center gap-2 text-danger py-1 px-2 rounded-2"
                    >
                      <Trash size={14} />
                      <span className="small">{t("common.delete")}</span>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown>
              </div>
            );
          })}

          <div ref={observerRef} className="py-2 text-center w-100">
            {isFetchingNextPage && (
              <div className="d-flex justify-content-center align-items-center gap-2 text-secondary py-2">
                <Spinner animation="border" size="sm" variant={isDark ? "light" : "dark"} />
                <span className="small">{t("common.loading")}</span>
              </div>
            )}
            {!hasNextPage && items.length > 0 && (
              <p className="text-secondary small fst-italic my-2">
                {t("chat.noMoreChats")}
              </p>
            )}
            {!isLoading && !isError && items.length === 0 && (
              <p className="text-secondary small fst-italic">{t("chat.noRecentChats")}</p>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <Modal
        show={showModal}
        onHide={() => setShowModal(false)}
        centered
        contentClassName="border-secondary rounded-4 shadow"
      >
        <Modal.Header closeButton className="border-secondary">
          <Modal.Title className="fs-6 fw-bold">{t("chat.deleteChatTitle")}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small text-body-secondary">
          {t("chat.deleteChatConfirm", { title: itemToDelete?.title || "" })}
        </Modal.Body>
        <Modal.Footer className="border-secondary pt-2 pb-2">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => setShowModal(false)}
            disabled={deleteConversationMutation.isPending}
            className="rounded-pill px-3"
          >
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={handleConfirmDelete}
            disabled={deleteConversationMutation.isPending}
            className="rounded-pill px-3"
          >
            {deleteConversationMutation.isPending ? t("common.deleting") : t("common.delete")}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export default ChatSideBarComponent;