import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  Title
} from "chart.js";

import { Doughnut } from "react-chartjs-2";
import { useTheme } from "../../Hooks/useTheme";

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  Title
);

export default function DoughnutComponent() {
  const { chartColors } = useTheme();

  const data = {
    labels: ["Shortlisted", "Rejected", "Pending"],

    datasets: [
      {
        label: "Cvs",
        data: [45, 60, 20],

        backgroundColor: [
          "#22C55E",
          "#EF4444",
          "#FACC15"
        ],

        borderColor: chartColors.doughnutBorder,
        borderWidth: 2,
        hoverOffset: 8,
        borderRadius: 5,
        spacing: 3
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "72%",

    plugins: {
      title: {
        display: true,
        text: "Screening Status",
        color: chartColors.title,
        font: {
          size: 18,
          weight: "600"
        },
        padding: {
          bottom: 24
        }
      },

      legend: {
        position: "bottom",
        labels: {
          color: chartColors.text,
          padding: 20,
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
        displayColors: true
      }
    }
  };

  return (
    <div className="themis-chart-card">
      <Doughnut data={data} options={options} />
    </div>
  );
}
