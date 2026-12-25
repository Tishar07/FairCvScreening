import { useMemo } from "react";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const truncateLabel = (text, maxLength = 20) => {
    const str = String(text ?? "");
    return str.length > maxLength ? `${str.slice(0, maxLength - 1)}…` : str;
};

export default function TopJobsBarComponent({ topJobs = [], isLoading = false }) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();

    const data = useMemo(
        () => ({
            labels: topJobs.map((job) => truncateLabel(job.title)),
            datasets: [
                {
                    label: t("status.Shortlisted"),
                    data: topJobs.map((job) => job.shortlistedCount),
                    backgroundColor: "#22C55E",
                    borderRadius: 4
                },
                {
                    label: t("status.Pending"),
                    data: topJobs.map((job) => job.pendingCount),
                    backgroundColor: "#FACC15",
                    borderRadius: 4
                },
                {
                    label: t("status.Rejected"),
                    data: topJobs.map((job) => job.rejectedCount),
                    backgroundColor: "#EF4444",
                    borderRadius: 4
                }
            ]
        }),
        [topJobs, t]
    );

    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: t("dashboard.topJobsTitle"),
                    color: chartColors.title,
                    font: {
                        size: 18,
                        weight: "600"
                    },
                    padding: {
                        bottom: 18
                    }
                },
                legend: {
                    position: "top",
                    labels: {
                        color: chartColors.text,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
                        padding: 16,
                        font: {
                            size: 12
                        }
                    }
                },
                tooltip: {
                    backgroundColor: chartColors.tooltipBg,
                    titleColor: chartColors.tooltipTitle,
                    bodyColor: chartColors.tooltipBody,
                    borderColor: chartColors.tooltipBorder,
                    borderWidth: 1,
                    padding: 12,
                    cornerRadius: 8,
                    callbacks: {
                        title: (items) => {
                            const idx = items?.[0]?.dataIndex ?? 0;
                            const job = topJobs[idx];
                            return job
                                ? t("dashboard.topJobsTooltipAvg", { title: job.title, avg: job.avgScore })
                                : items?.[0]?.label || "";
                        }
                    }
                }
            },
            scales: {
                x: {
                    stacked: true,
                    ticks: {
                        color: chartColors.text,
                        font: {
                            size: 12
                        }
                    },
                    grid: {
                        display: false
                    },
                    border: {
                        display: false
                    }
                },
                y: {
                    stacked: true,
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: t("dashboard.applications"),
                        color: chartColors.text
                    },
                    ticks: {
                        color: chartColors.text,
                        precision: 0
                    },
                    grid: {
                        color: chartColors.grid
                    },
                    border: {
                        display: false
                    }
                }
            }
        }),
        [chartColors, topJobs, t]
    );

    return (
        <div className="themis-chart-card d-flex flex-column" style={{ height: "100%" }}>
            {isLoading ? (
                <div className="m-auto" style={{ color: "var(--text-muted)" }}>
                    {t("dashboard.loadingTopJobs")}
                </div>
            ) : topJobs.length === 0 ? (
                <div className="m-auto text-center" style={{ color: "var(--text-muted)" }}>
                    <i className="bi bi-briefcase fs-3 d-block mb-2" aria-hidden="true"></i>
                    {t("dashboard.noTopJobs")}
                </div>
            ) : (
                <div className="flex-grow-1" style={{ position: "relative", minHeight: 0 }}>
                    <Bar data={data} options={options} />
                </div>
            )}
        </div>
    );
}
