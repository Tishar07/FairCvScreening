import { useState } from "react";
import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";
import Form from "react-bootstrap/Form";
import Badge from "react-bootstrap/Badge";
import { toast } from "react-toastify";

import { useGetSkillDetails } from "../../Hooks/skillHooks/useSkills";
import { useCreateSkill, useUpdateSkill } from "../../Hooks/skillHooks/createUpdateSkillHook";
import { useLanguage } from "../../Hooks/useLanguage";

function SkillModalForm({
    isEditView,
    skillId,
    skillDetails,
    isSkillLoading,
    isSkillError,
    skillError,
    handleClose
}) {
    const { t, statusLabel } = useLanguage();
    const [name, setName] = useState(() => (isEditView ? skillDetails?.name || "" : ""));
    const createSkillMutation = useCreateSkill();
    const updateSkillMutation = useUpdateSkill();

    const handleSubmit = (e) => {
        e.preventDefault();

        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error(t("skills.nameRequiredToast"));
            return;
        }

        const skillData = { name: trimmedName };

        if (isEditView) {
            updateSkillMutation.mutate(
                { skillId, skillData },
                {
                    onSuccess: () => {
                        toast.success(t("skills.updatedToast"));
                        handleClose();
                    },
                    onError: (err) => {
                        toast.error(err.message || t("skills.updateFailedToast"));
                    }
                }
            );
        } else {
            createSkillMutation.mutate(skillData, {
                onSuccess: () => {
                    toast.success(t("skills.createdToast"));
                    handleClose();
                },
                onError: (err) => {
                    toast.error(
                        err.response?.data?.detail ||
                            err.message ||
                            t("skills.createFailedToast")
                    );
                }
            });
        }
    };

    return (
        <Form onSubmit={handleSubmit}>
            <Modal.Body>
                {isEditView && isSkillLoading && (
                    <p className="text-muted mb-3">{t("skills.loadingDetails")}</p>
                )}

                {isEditView && isSkillError && (
                    <div className="alert alert-danger">
                        {skillError?.message || t("skills.loadDetailsError")}
                    </div>
                )}

                <Form.Group controlId="skillNameInput">
                    <Form.Label>{t("skills.nameLabel")}</Form.Label>
                    <Form.Control
                        type="text"
                        placeholder={t("skills.namePh")}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={isEditView && isSkillLoading}
                        required
                    />
                </Form.Group>

                {isEditView && skillDetails && (
                    <div className="mt-4">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                            <span className="fw-semibold">
                                {t("skills.linkedJobsCount", { count: skillDetails.jobsCount ?? 0 })}
                            </span>
                        </div>

                        {skillDetails.jobs?.length > 0 ? (
                            skillDetails.jobs.map((job) => (
                                <div
                                    key={job.id}
                                    className="d-flex justify-content-between align-items-center border rounded p-2 mb-2"
                                >
                                    <span className="fw-semibold">{job.title}</span>
                                    <div className="d-flex align-items-center gap-2">
                                        {job.importance && (
                                            <Badge
                                                bg={
                                                    job.importance === "Required"
                                                        ? "success"
                                                        : job.importance === "Preferred"
                                                          ? "primary"
                                                          : "secondary"
                                                }
                                            >
                                                {t(`jobs.importance.${job.importance}`)}
                                            </Badge>
                                        )}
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
                                {t("skills.noLinkedJobs")}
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
                        (isEditView && (isSkillLoading || isSkillError)) ||
                        createSkillMutation.isPending ||
                        updateSkillMutation.isPending
                    }
                >
                    {createSkillMutation.isPending || updateSkillMutation.isPending
                        ? isEditView
                            ? t("common.updating")
                            : t("common.creating")
                        : isEditView
                          ? t("skills.updateBtn")
                          : t("skills.createSubmitBtn")}
                </Button>
            </Modal.Footer>
        </Form>
    );
}

export default function SkillAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    skillId = null
}) {
    const { t } = useLanguage();
    const {
        data: skillDetails,
        isLoading: isSkillLoading,
        isError: isSkillError,
        error: skillError
    } = useGetSkillDetails(isEditView && show ? skillId : null);

    return (
        <Modal
            show={show}
            onHide={handleClose}
            size="lg"
            centered
        >
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView ? t("skills.modalEditTitle") : t("skills.modalCreateTitle")}
                </Modal.Title>
            </Modal.Header>

            {show && (
                <SkillModalForm
                    key={
                        isEditView
                            ? `edit-${skillId}-${skillDetails?.id ?? "loading"}`
                            : "create"
                    }
                    isEditView={isEditView}
                    skillId={skillId}
                    skillDetails={skillDetails}
                    isSkillLoading={isSkillLoading}
                    isSkillError={isSkillError}
                    skillError={skillError}
                    handleClose={handleClose}
                />
            )}
        </Modal>
    );
}
