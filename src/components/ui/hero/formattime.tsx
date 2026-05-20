export default function FormatTime(date: Date) {
  const timeStr = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const seconds = date.getSeconds().toString().padStart(2, "0");
  return (
    <>
      {timeStr}
      <sub
        style={{
          fontSize: "0.45em",
          marginLeft: "4px",
          opacity: 0.8,
          verticalAlign: "baseline",
          position: "relative",
          top: "-0.2em",
        }}
      >
        {seconds}
      </sub>
    </>
  );
}
