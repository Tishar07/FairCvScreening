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
import { useLanguage } from "../../Hooks/useLanguage";

function DepartmentModalForm({
    isEditView,
    departmentId,
    departmentDetails,
    isDepartmentLoading,
    isDepartmentError,
    departmentError,
    handleClose
}) {
    const { t, statusLabel } = useLanguage();
    const [name, setName] = useState(() =>
        isEditView ? departmentDetails?.name || "" : ""
    );
    const createDepartmentMutation = useCreateDepartment();
    const updateDepartmentMutation = useUpdateDepartment();

    const handleSubmit = (e) => {
        e.preventDefault();

        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error(t("depts.nameRequiredToast"));
            return;
        }

        const departmentData = { name: trimmedName };

        if (isEditView) {
            updateDepartmentMutation.mutate(
                { departmentId, departmentData },
                {
                    onSuccess: () => {
                        toast.success(t("depts.updatedToast"));
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || t("depts.updateFailedToast"));
                    }
                }
            );
        } else {
            createDepartmentMutation.mutate(departmentData, {
                onSuccess: () => {
                    toast.success(t("depts.createdToast"));
                    handleClose();
                },
                onError: (err) => {
                    toast.error(
                        err.response?.data?.detail ||
                            err.message ||
                            t("depts.createFailedToast")
                    );
                }
            });
        }
    };

    return (
        <Form onSubmit={handleSubmit}>
            <Modal.Body>
                {isEditView && isDepartmentLoading && (
                    <p className="text-muted mb-3">{t("depts.loadingDetails")}</p>
                )}

                {isEditView && isDepartmentError && (
                    <div className="alert alert-danger">
                        {departmentError?.message || t("depts.loadDetailsError")}
                    </div>
                )}

                <Form.Group controlId="departmentNameInput">
                    <Form.Label>{t("depts.nameLabel")}</Form.Label>
                    <Form.Control
                        type="text"
                        placeholder={t("depts.namePh")}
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
                                {t("depts.linkedJobsCount", { count: departmentDetails.jobsCount ?? 0 })}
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
                                            {t("depts.openingsBadge", { count: job.numOpenings })}
                                        </Badge>
                                        <Badge
                                            bg={
                                                (job.status || "").toUpperCase() === "ACTIVE"
                                                    ? "success"
                                                    : "secondary"
                                            }
                                        >
                                            {statusLabel(job.status)}
                                        </Badge>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <p className="text-muted small mb-0">
                                {t("depts.noLinkedJobs")}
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
                    {t("common.close")}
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
                            ? t("common.updating")
                            : t("common.creating")
                        : isEditView
                          ? t("depts.updateBtn")
                          : t("depts.createSubmitBtn")}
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
    const { t } = useLanguage();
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
                    {isEditView ? t("depts.modalEditTitle") : t("depts.modalCreateTitle")}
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
