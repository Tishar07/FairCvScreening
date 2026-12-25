import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useLanguage } from "../../Hooks/useLanguage";

export default function ApplicationDeleteModalComponent({
    applicantId,
    applicantName,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    const { t } = useLanguage();

    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton>
                <Modal.Title>{t("apps.deleteTitle")}</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {t("apps.deleteConfirm", { name: applicantName || "" })}

                <p className="text-danger mt-2 mb-0">
                    {t("apps.deleteIrreversible")}
                </p>
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    type="button"
                    onClick={onHide}
                    disabled={isDeleting}
                >
                    {t("common.cancel")}
                </Button>

                <Button
                    variant="danger"
                    type="button"
                    onClick={() => onDelete(applicantId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? t("common.deleting") : t("common.delete")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
