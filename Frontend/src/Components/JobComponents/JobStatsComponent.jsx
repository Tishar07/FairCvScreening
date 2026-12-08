import { Card, Row, Col } from "react-bootstrap";

const jobData = [
    {
        title: "Total Jobs",
        value: 120,
        percentage: "30.5%",
        color: "#0d6efd"
    },
    {
        title: "Active Job Openings",
        value: 12,
        percentage: "30.5%",
        color: "#00c853"
    },
    {
        title: "Closed Jobs",
        value: 23,
        percentage: "30.5%",
        color: "#ff0707ff"
    }
];

function JobStats({ title, value, percentage, color }) {
    return (
        <Card
            className="h-100 themis-card"
            style={{
                borderLeft: `4px solid ${color}`,
                overflow: "hidden"
            }}
        >
            <Card.Header
                className="themis-card-header fs-5 fw-semibold"
                style={{
                    color: color,
                    padding: "18px 20px"
                }}
            >
                {title}
            </Card.Header>

            <Card.Body style={{ padding: "24px 20px" }}>
                <Card.Title
                    style={{
                        color: "var(--text-strong)",
                        fontSize: "2.5rem",
                        fontWeight: "700",
                        marginBottom: "8px"
                    }}
                >
                    {value}
                </Card.Title>

                <Card.Text
                    style={{
                        color: color,
                        fontSize: "0.95rem",
                        marginBottom: 0
                    }}
                >
                    <span style={{ marginRight: "6px" }}>↗</span>
                    <span className="fw-semibold">{percentage}</span>
                    <span style={{ color: "var(--text-muted)", marginLeft: "6px" }}>
                        vs last month
                    </span>
                </Card.Text>
            </Card.Body>
        </Card>
    );
}

export default function JobStatsComponent() {
    return (
        <Row className="g-4">
            {jobData.map((item) => (
                <Col key={item.title} xs={12} sm={6} lg={3}>
                    <JobStats {...item} />
                </Col>
            ))}
        </Row>
    );
}
