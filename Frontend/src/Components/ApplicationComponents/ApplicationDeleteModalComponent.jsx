import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

export default function ApplicationDeleteModalComponent({
    applicantId,
    applicantName,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    return (
        <Modal show={show} onHide={onHide} centered>
            <Modal.Header closeButton>
                <Modal.Title>Delete Application</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                Are you sure you want to delete the application for{" "}
                <strong>{applicantName}</strong>?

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
                    onClick={() => onDelete(applicantId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? "Deleting..." : "Delete"}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}
