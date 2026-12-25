import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useLanguage } from "../../Hooks/useLanguage";

export default function DepartmentDeleteModalComponent({
    departmentId,
    departmentName,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    const { t } = useLanguage();

    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton>
                <Modal.Title>{t("depts.deleteTitle")}</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {t("depts.deleteConfirm", { name: departmentName || "" })}

                <p className="text-danger mt-2 mb-0">
                    {t("depts.deleteIrreversible")}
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
                    onClick={() => onDelete(departmentId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? t("common.deleting") : t("common.delete")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
