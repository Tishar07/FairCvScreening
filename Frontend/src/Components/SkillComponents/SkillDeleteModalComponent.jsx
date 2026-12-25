import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import { useLanguage } from "../../Hooks/useLanguage";

export default function SkillDeleteModalComponent({
    skillId,
    skillName,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    const { t } = useLanguage();

    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton>
                <Modal.Title>{t("skills.deleteTitle")}</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {t("skills.deleteConfirm", { name: skillName || "" })}

                <p className="text-danger mt-2 mb-0">
                    {t("skills.deleteIrreversible")}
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
                    onClick={() => onDelete(skillId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? t("common.deleting") : t("common.delete")}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
