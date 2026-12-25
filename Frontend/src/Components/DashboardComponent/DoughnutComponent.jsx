import { useMemo } from "react";
import {
    Chart as ChartJS,
    ArcElement,
    Tooltip,
    Legend,
    Title
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";
import { useLanguage } from "../../Hooks/useLanguage";

ChartJS.register(ArcElement, Tooltip, Legend, Title);

export default function DoughnutComponent({ screeningStatus, isLoading = false }) {
    const { chartColors } = useTheme();
    const { t } = useLanguage();

    const shortlisted = screeningStatus?.shortlisted ?? 0;
    const rejected = screeningStatus?.rejected ?? 0;
    const pending = screeningStatus?.pending ?? 0;
    const total = screeningStatus?.total ?? shortlisted + rejected + pending;

    const data = useMemo(
        () => ({
            labels: [t("status.Shortlisted"), t("status.Rejected"), t("status.Pending")],
            datasets: [
                {
                    label: t("dashboard.applications"),
                    data: [shortlisted, rejected, pending],
                    backgroundColor: ["#22C55E", "#EF4444", "#FACC15"],
                    borderColor: chartColors.doughnutBorder,
                    borderWidth: 2,
                    hoverOffset: 8,
                    borderRadius: 5,
                    spacing: 3
                }
            ]
        }),
        [shortlisted, rejected, pending, chartColors.doughnutBorder, t]
    );

    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            cutout: "70%",
            plugins: {
                title: {
                    display: true,
                    text: t("dashboard.screeningStatusTitle"),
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
                    position: "bottom",
                    labels: {
                        color: chartColors.text,
                        padding: 18,
                        usePointStyle: true,
                        pointStyle: "circle",
                        boxWidth: 8,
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
                    displayColors: true,
                    callbacks: {
                        label: (context) => {
                            const value = Number(context.raw ?? 0);
                            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";
                            return ` ${context.label}: ${value} (${pct}%)`;
                        }
                    }
                }
            }
        }),
        [chartColors, total, t]
    );

    return (
        <div className="themis-chart-card d-flex flex-column" style={{ height: "100%" }}>
            {isLoading ? (
                <div className="m-auto" style={{ color: "var(--text-muted)" }}>
                    {t("dashboard.loadingScreening")}
                </div>
            ) : total === 0 ? (
                <div className="m-auto text-center" style={{ color: "var(--text-muted)" }}>
                    <i className="bi bi-pie-chart fs-3 d-block mb-2" aria-hidden="true"></i>
                    {t("dashboard.noScreeningData")}
                </div>
            ) : (
                <div className="flex-grow-1" style={{ position: "relative", minHeight: 0 }}>
                    <Doughnut data={data} options={options} />
                </div>
            )}
        </div>
    );
}
