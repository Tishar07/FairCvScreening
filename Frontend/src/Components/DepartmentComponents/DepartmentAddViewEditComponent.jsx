import { useState } from "react";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Badge from "react-bootstrap/Badge";
import { toast } from "react-toastify";

import { useGetDepartmentDetails } from "../../Hooks/departmentHooks/useDepartments";
import {
    useCreateDepartment,
    useUpdateDepartment
} from "../../Hooks/departmentHooks/createUpdateDepartmentHook";

function DepartmentModalForm({
    isEditView,
    departmentId,
    departmentDetails,
    isDepartmentLoading,
    isDepartmentError,
    departmentError,
    handleClose
}) {
    const [name, setName] = useState(() =>
        isEditView ? departmentDetails?.name || "" : ""
    );
    const createDepartmentMutation = useCreateDepartment();
    const updateDepartmentMutation = useUpdateDepartment();

    const handleSubmit = (e) => {
        e.preventDefault();

        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error("Department name is required.");
            return;
        }

        const departmentData = { name: trimmedName };

        if (isEditView) {
            updateDepartmentMutation.mutate(
                { departmentId, departmentData },
                {
                    onSuccess: () => {
                        toast.success("Department updated successfully!");
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || "Failed to update department.");
                    }
                }
            );
        } else {
            createDepartmentMutation.mutate(departmentData, {
                onSuccess: () => {
                    toast.success("Department created successfully!");
                    handleClose();
                },
                onError: (err) => {
                    toast.error(
                        err.response?.data?.detail ||
                            err.message ||
                            "Failed to create department."
                    );
                }
            });
        }
    };

    return (
        <Form onSubmit={handleSubmit}>
            <Modal.Body>
                {isEditView && isDepartmentLoading && (
                    <p className="text-muted mb-3">Loading department details...</p>
                )}

                {isEditView && isDepartmentError && (
                    <div className="alert alert-danger">
                        {departmentError?.message || "Failed to load department details"}
                    </div>
                )}

                <Form.Group controlId="departmentNameInput">
                    <Form.Label>Department Name</Form.Label>
                    <Form.Control
                        type="text"
                        placeholder="Enter department name (e.g., Engineering, Product)"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={isEditView && isDepartmentLoading}
                        required
                    />
                </Form.Group>

                {isEditView && departmentDetails && (
                    <div className="mt-4">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                            <span className="fw-semibold">
                                Linked Jobs ({departmentDetails.jobsCount ?? 0})
                            </span>
                        </div>

                        {departmentDetails.jobs?.length > 0 ? (
                            departmentDetails.jobs.map((job) => (
                                <div
                                    key={job.id}
                                    className="d-flex justify-content-between align-items-center border rounded p-2 mb-2"
                                >
                                    <span className="fw-semibold">{job.title}</span>
                                    <div className="d-flex align-items-center gap-2">
                                        <Badge bg="info" text="dark">
                                            Openings: {job.numOpenings}
                                        </Badge>
                                        <Badge
                                            bg={
                                                (job.status || "").toUpperCase() === "ACTIVE"
                                                    ? "success"
                                                    : "secondary"
                                            }
                                        >
                                            {job.status}
                                        </Badge>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <p className="text-muted small mb-0">
                                This department has no jobs assigned yet.
                            </p>
                        )}
                    </div>
                )}
            </Modal.Body>

            <Modal.Footer>
                <Button
                    variant="secondary"
                    type="button"
                    onClick={handleClose}
                >
                    Close
                </Button>

                <Button
                    variant="success"
                    type="submit"
                    disabled={
                        (isEditView && (isDepartmentLoading || isDepartmentError)) ||
                        createDepartmentMutation.isPending ||
                        updateDepartmentMutation.isPending
                    }
                >
                    {createDepartmentMutation.isPending ||
                    updateDepartmentMutation.isPending
                        ? isEditView
                            ? "Updating..."
                            : "Creating..."
                        : isEditView
                          ? "Update Department"
                          : "Create Department"}
                </Button>
            </Modal.Footer>
        </Form>
    );
}

export default function DepartmentAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    departmentId = null
}) {
    const {
        data: departmentDetails,
        isLoading: isDepartmentLoading,
        isError: isDepartmentError,
        error: departmentError
    } = useGetDepartmentDetails(isEditView && show ? departmentId : null);

    return (
        <Modal
            show={show}
            onHide={handleClose}
            size="lg"
            centered
        >
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView ? "View / Edit Department" : "Create Department"}
                </Modal.Title>
            </Modal.Header>

            {show && (
                <DepartmentModalForm
                    key={
                        isEditView
                            ? `edit-${departmentId}-${departmentDetails?.id ?? "loading"}`
                            : "create"
                    }
                    isEditView={isEditView}
                    departmentId={departmentId}
                    departmentDetails={departmentDetails}
                    isDepartmentLoading={isDepartmentLoading}
                    isDepartmentError={isDepartmentError}
                    departmentError={departmentError}
                    handleClose={handleClose}
                />
            )}
        </Modal>
    );
}
