import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import Form from 'react-bootstrap/Form';
import Badge from 'react-bootstrap/Badge';
import { useState, useEffect } from 'react';

import { useGetDepartment } from '../../Hooks/departmentHooks/getDepartmentHooks';
import { useGetJobDetails, useGetJobSkill} from '../../Hooks/jobHooks/useJobs';
import { useCreateJob, useUpdateJob } from '../../Hooks/jobHooks/createUpdateJobHook';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';


export default function JobAddViewEditComponent({
    show,
    handleClose,
    isEditView = false,
    jobId = null,
}) {

    const updateJobMutation = useUpdateJob();

    //Skills Data
    const { data: skillsData,isLoading: isSkillsLoading,isError: isSkillsError } = useGetJobSkill();

    const skillOptions = skillsData?.map(skill => ({
        name: skill.name,
        id: skill.skillId
    })) ?? [];

    // Department data
    const {
        data: departmentList,
        isLoading,
        isError,
        error
    } = useGetDepartment();

    // Job states
    const createJob = useCreateJob();
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [departmentId, setDepartmentId] = useState("");
    const [location, setLocation] = useState("");
    const [level, setLevel] = useState("");
    const [numOpenings, setNumOfOpenings] = useState(1);
    const [experienceRequired, setExpYears] = useState(0);

    // Skill states
    const [selectedSkill, setSelectedSkill] = useState("");
    const [importance, setImportance] = useState("Required");
    const [skills, setSkills] = useState([]);

    const {
        data: jobDetails,
        isLoading: isJobLoading,
        isError: isJobError,
        error: jobError
    } = useGetJobDetails(isEditView && show ? jobId : null);


    // Importance weights
    const importanceWeights = {
        "Required": 5,
        "Preferred": 3,
        "Nice to have": 2
    };

    // Reset form
    const resetForm = () => {
        setTitle("");
        setDescription("");
        setDepartmentId("");
        setLocation("");
        setLevel("");
        setNumOfOpenings(1);
        setExpYears(0);

        setSelectedSkill("");
        setImportance("Required");
        setSkills([]);
    };

    // Close modal
    const handleModalClose = () => {
        resetForm();
        handleClose();
    };

    // Populate form when editing
    useEffect(() => {

        if (show && isEditView && jobDetails) {
            console.log(jobDetails)

            setTitle(jobDetails.title || "");
            setDescription(jobDetails.description || "");

            setDepartmentId(
                String(jobDetails.departmentId ?? "")
            );

            setLocation(jobDetails.location || "");
            setLevel(jobDetails.level || "");

            setNumOfOpenings(jobDetails.numOpenings ?? 1);
            setExpYears(jobDetails.experienceRequired ?? 0);

            // Populate skills from backend
            if (jobDetails.skills?.length){
                setSkills(
                    (jobDetails.skills || [])
                        .map(skill => ({
                            name: skill.name,
                            id: Number(skill.skill_id),
                            weight: Number(skill.weight),
                            importance: skill.importance
                        }))
                        .sort((a, b) => b.weight - a.weight)
                );
            }

        }

        if (show && !isEditView) {
            resetForm();
        }

    }, [show, isEditView, jobDetails]);

    // Add skill
    const handleAddSkill = () => {
        const skill = skillOptions.find(
            s => String(s.id) === String(selectedSkill)
        );

        if (!skill) {
            toast.error("Please select a valid skill.");
            return;
        }

        // Prevent duplicates
        if (skills.some(s => Number(s.id) === Number(skill.id))) {
            toast.warning("This skill has already been added.");
            return;
        }

        const weight = importanceWeights[importance];

        setSkills(prev => [
            ...prev,
            {
                name: skill.name,
                id:  Number(skill.id),
                weight,
                importance
            }
        ].sort((a, b) => b.weight - a.weight));

        setSelectedSkill("");
        setImportance("Required");
    };

    // Remove skill
    const handleRemoveSkill = (id) => {
        setSkills(prev =>
            prev.filter(s => s.id !== id)
        );
    };

    // Submit job data
    const handleSubmit = (e) => {
        e.preventDefault();

        const jobData = {
            title,
            description,
            departmentId: Number(departmentId),
            location,
            level,
            status: "ACTIVE",
            numOpenings: Number(numOpenings),
            experienceRequired: Number(experienceRequired),

            skillsId: skills.map(skill => ({
                name: skill.name,
                id: Number(skill.id),
                weight: Number(skill.weight),
                importance: skill.importance
            }))
        };

        if (isEditView) {
            updateJobMutation.mutate({jobId: jobId,jobData: jobData},
                {
                    onSuccess: () => {
                        toast.success("Job updated successfully!");
                        resetForm();
                        handleClose();
                    },
                    onError: (error) => {
                        toast.error(error.message || "Failed to update job.");
                    }
                }
            );
        } else {
            createJob.mutate(jobData, {
                onSuccess: () => {
                    toast.success("Job created successfully!");
                    resetForm();
                    handleClose();
                },
                onError: (error) => {
                    toast.error(
                        error.response?.data?.detail ||
                        error.message ||
                        "Failed to create job."
                    );
                }
            });
        }
    };

    return (
    <>
        <Modal
            show={show}
            onHide={handleModalClose}
            size="lg"
            centered
        >
            <Modal.Header closeButton>
                <Modal.Title className="fw-bold">
                    {isEditView ? "Edit Job" : "Create Job"}
                </Modal.Title>
            </Modal.Header>

            <Form onSubmit={handleSubmit}>
                <Modal.Body>

                    {/* Title */}
                    <Form.Group>
                        <Form.Label>Title</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder="Enter title"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Description */}
                    <Form.Group className="mt-3">
                        <Form.Label>Description</Form.Label>
                        <Form.Control
                            as="textarea"
                            rows={6}
                            placeholder="Write your job description."
                            value={description}
                            onChange={e => setDescription(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Department */}
                    <Form.Group className="mt-3">
                        <Form.Label>Department</Form.Label>

                        {isError ? (
                            <p className="text-danger">
                                Failed to load departments: {error.message}
                            </p>
                        ) : (
                            <Form.Select
                                value={departmentId}
                                onChange={e => setDepartmentId(e.target.value)}
                                disabled={isLoading}
                                required
                            >
                                <option value="">
                                    {isLoading
                                        ? "Loading departments..."
                                        : "Select Department"}
                                </option>

                                {departmentList?.map(department => (
                                    <option
                                        key={department.id}
                                        value={department.id}
                                    >
                                        {department.name}
                                    </option>
                                ))}
                            </Form.Select>
                        )}
                    </Form.Group>

                    {/* Skills */}
                    <Form.Group className="mt-3">
                        <Form.Label>Required Skills</Form.Label>

                        <div className="d-flex gap-2">

                            {/* Skill dropdown */}
                            <Form.Select
                                value={selectedSkill}
                                onChange={e => setSelectedSkill(e.target.value)}
                                disabled={isSkillsLoading || isSkillsError}
                            >
                                <option value="">Select Skill</option>
                                {
                                    isSkillsLoading ? (
                                        <p>Loading Skills</p>
                                    )
                                    : isSkillsError ?(
                                        <p>Failed to load skills</p>
                                    ):(
                                        skillOptions.map(skill =>(
                                            <option  value={skill.id} key={skill.id}>{skill.name}</option>
                                        ))
                                    )
                                }
                            </Form.Select>

                            {/* Importance dropdown */}
                            <Form.Select
                                value={importance}
                                onChange={e => setImportance(e.target.value)}
                            >
                                <option value="Required">Required (5)</option>
                                <option value="Preferred">Preferred (3)</option>
                                <option value="Nice to have">
                                    Nice to have (2)
                                </option>
                            </Form.Select>

                            <Button
                                variant="success"
                                type="button"
                                onClick={handleAddSkill}
                                disabled={
                                    !selectedSkill ||
                                    skills.some(
                                        s => s.id === Number(selectedSkill)
                                    )
                                }
                            >
                                Add
                            </Button>

                        </div>
                    </Form.Group>

                    {/* Selected skills */}
                    {skills.length > 0 && (
                        <Form.Group className="mt-3">

                            <Form.Label>
                                Selected Skills ({skills.length})
                            </Form.Label>

                            {skills.map(skill => (
                                <div
                                    key={skill.id}
                                    className="d-flex justify-content-between align-items-center border rounded p-2 mb-2"
                                >
                                    <div>
                                        <span className="fw-semibold">
                                            {skill.name}
                                        </span>

                                        <Badge
                                            bg={
                                                skill.importance === "Required"
                                                    ? "success"
                                                    : skill.importance === "Preferred"
                                                        ? "primary"
                                                        : "secondary"
                                            }
                                            className="ms-2"
                                        >
                                            {skill.importance}
                                        </Badge>

                                        <Badge
                                            bg="info"
                                            text="dark"
                                            className="ms-2"
                                        >
                                            Weight: {skill.weight}
                                        </Badge>
                                    </div>

                                    <Button
                                        variant="outline-danger"
                                        size="sm"
                                        type="button"
                                        onClick={() => handleRemoveSkill(skill.id)}
                                    >
                                        Remove
                                    </Button>
                                </div>
                            ))}

                        </Form.Group>
                    )}

                    {/* Location */}
                    <Form.Group className="mt-3">
                        <Form.Label>Location</Form.Label>
                        <Form.Control
                            type="text"
                            placeholder="Enter Location"
                            value={location}
                            onChange={e => setLocation(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Level */}
                    <Form.Group className="mt-3">
                        <Form.Label>Level</Form.Label>

                        <Form.Select
                            value={level}
                            onChange={e => setLevel(e.target.value)}
                            required
                        >
                            <option value="">Select Level</option>
                            <option value="Senior">Senior</option>
                            <option value="Mid">Mid</option>
                            <option value="Junior">Junior</option>
                            <option value="Internship">Internship</option>
                        </Form.Select>
                    </Form.Group>

                    {/* Number of openings */}
                    <Form.Group className="mt-3">
                        <Form.Label>Number of Openings</Form.Label>
                        <Form.Control
                            type="number"
                            min="1"
                            max="100"
                            value={numOpenings}
                            onChange={e => setNumOfOpenings(e.target.value)}
                            required
                        />
                    </Form.Group>

                    {/* Experience */}
                    <Form.Group className="mt-3">
                        <Form.Label>Experience Required (Years)</Form.Label>
                        <Form.Control
                            type="number"
                            min="0"
                            max="50"
                            step="0.5"
                            value={experienceRequired}
                            onChange={e => setExpYears(e.target.value)}
                            required
                        />
                    </Form.Group>

                </Modal.Body>

                <Modal.Footer>
                    <Button
                        variant="secondary"
                        type="button"
                        onClick={handleModalClose}
                    >
                        Close
                    </Button>

                    <Button
                        variant="success"
                        type="submit"
                        disabled={
                            isLoading ||
                            isError ||
                            isJobLoading ||
                            (isEditView && isJobError) ||
                            createJob.isPending ||
                            updateJobMutation.isPending
                        }
                    >
                        {createJob.isPending || updateJobMutation.isPending
                            ? (isEditView ? "Updating..." : "Creating...")
                            : (isEditView ? "Update Job" : "Create Job")}
                    </Button>
                    
                </Modal.Footer>

            </Form>
        </Modal>
    </>
    );
}
