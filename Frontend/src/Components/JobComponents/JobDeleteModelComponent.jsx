import Button from 'react-bootstrap/esm/Button';
import Modal from 'react-bootstrap/Modal';
import { useLanguage } from '../../Hooks/useLanguage';

export default function DeleteModalComponent({
    jobId,
    jobTitle,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    const { t } = useLanguage();

    return (
        <Modal show={show} onHide={onHide} centered> 
            <Modal.Header closeButton>
                <Modal.Title>{t("jobs.deleteTitle")}</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {t("jobs.deleteConfirm", { title: jobTitle || "" })}

                <p className="text-danger mt-2 mb-0">
                    {t("jobs.deleteIrreversible")}
                </p>
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    onClick={onHide}
                    disabled={isDeleting}
                >
                    {t("common.cancel")}
                </Button>

                <Button
                    variant="danger"
                    onClick={() => onDelete(jobId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? t("common.deleting") : t("common.delete")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}