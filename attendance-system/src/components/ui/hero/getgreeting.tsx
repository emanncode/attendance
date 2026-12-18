export default function GetGreting(hour: number) {
  if (hour >= 5 && hour < 12)
    return {
      text: "Good Morning ☀️",
      tagline: "A fresh start awaits you.\nMake today count.",
    };
  if (hour >= 12 && hour < 17)
    return {
      text: "Good Afternoon 🌤️",
      tagline: "Keep pushing forward.\nYou're doing great.",
    };
  if (hour >= 17 && hour < 21)
    return {
      text: "Good Evening 🌆",
      tagline: "Almost there.\nFinish strong today.",
    };
  return {
    text: "Good Night 🌙",
    tagline: "Rest well tonight.\nSee you tomorrow.",
  };
}
