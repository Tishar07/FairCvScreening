import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

export default function SkillDeleteModalComponent({
    skillId,
    skillName,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton>
                <Modal.Title>Delete Skill</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                Are you sure you want to delete <strong>{skillName}</strong>?

                <p className="text-danger mt-2 mb-0">
                    This action cannot be undone.
                </p>
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    type="button"
                    onClick={onHide}
                    disabled={isDeleting}
                >
                    Cancel
                </Button>

                <Button
                    variant="danger"
                    type="button"
                    onClick={() => onDelete(skillId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? "Deleting..." : "Delete"}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
