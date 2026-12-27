export function describeChange(label, current, previous, formatValue) {
  if (!previous && !current) return `There was no ${label} in either period.`;
  if (!previous) return `The selected period recorded ${formatValue(current)}; there was no previous ${label} to compare.`;
  const difference = current - previous;
  if (!difference) return `${label[0].toUpperCase()}${label.slice(1)} was unchanged from the previous period.`;
  const change = ((Math.abs(difference) / previous) * 100).toFixed(1);
  const direction = difference > 0 ? "increased" : "decreased";
  return `${label[0].toUpperCase()}${label.slice(1)} ${direction} ${change}% (${formatValue(Math.abs(difference))}) compared with the previous period.`;
}

export function getComparisonState(currentActivity, previousActivity) {
  if (previousActivity.length) return { available: true, message: "" };
  if (!currentActivity.length) {
    return {
      available: false,
      message: "No activity was recorded in either the selected period or the preceding equal-length period."
    };
  }
  return {
    available: false,
    message: "No activity was recorded in the preceding equal-length period. Current-period insights remain available, but period-over-period comparisons cannot be calculated."
  };
}
