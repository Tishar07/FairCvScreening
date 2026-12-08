import Button from 'react-bootstrap/esm/Button';
import Modal from 'react-bootstrap/Modal';

export default function DeleteModalComponent({
    jobId,
    jobTitle,
    show,
    onHide,
    onDelete,
    isDeleting
}) {
    return (
        <Modal show={show} onHide={onHide} centered> 
            <Modal.Header closeButton>
                <Modal.Title>Delete Job</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                Are you sure you want to delete <strong>{jobTitle}</strong>?

                <p className="text-danger mt-2 mb-0">
                    This action cannot be undone.
                </p>
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    onClick={onHide}
                    disabled={isDeleting}
                >
                    Cancel
                </Button>

                <Button
                    variant="danger"
                    onClick={() => onDelete(jobId)}
                    disabled={isDeleting}
                >
                    {isDeleting ? "Deleting..." : "Delete"}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}