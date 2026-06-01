import { useState, useEffect } from "react";
import GetGreeting from "@/components/ui/hero/getgreeting";
import CheckInForm from "@/components/CheckInForm";
import CheckOutForm from "@/components/CheckOutForm";
import FormatTime from "@/components/ui/hero/formattime";
import formatDate from "@/components/ui/hero/formatdate";

type Tab = "check-in" | "check-out";

const SLIDES = [
  { bg: "linear-gradient(135deg, #0d2150 0%, #0a1628 100%)" },
  { bg: "linear-gradient(135deg, #0d3050 0%, #0a1628 100%)" },
  { bg: "linear-gradient(135deg, #14203a 0%, #0a1628 100%)" },
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("check-in");
  const [now, setNow] = useState(new Date());
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const adv = setInterval(
      () => setSlideIdx((i) => (i + 1) % SLIDES.length),
      5000,
    );
    return () => clearInterval(adv);
  }, []);

  const { text: greetText, tagline } = GetGreeting(now.getHours());

  const headerContent =
    activeTab === "check-in"
      ? {
          title: "Welcome back 👋",
          sub: "Record your attendance for today",
        }
      : {
          title: "Calling it a day? 🏃‍♂️",
          sub: "Don't forget to record your sign-out time",
        };

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(circle at top right, rgba(255,107,0,0.06), transparent 25%), #f8fafc",
        fontFamily: "var(--font-body)",
      }}
    >
      <div
        className="flex flex-col lg:flex-row w-full min-h-screen lg:h-screen relative overflow-y-auto lg:overflow-hidden"
      >
        {/* Desktop Sidebar */}
        <div
          className="hidden lg:flex w-[42%] shrink-0 relative flex-col p-10 overflow-hidden h-full"
        >
          {SLIDES.map((s, i) => (
            <div
              key={i}
              style={{
                position: "absolute",
                inset: 0,
                background: s.bg,
                opacity: i === slideIdx ? 1 : 0,
                transition: "opacity 1.2s ease",
              }}
            />
          ))}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(135deg, rgba(10,22,40,0.88) 0%, rgba(13,31,60,0.75) 60%, rgba(26,58,107,0.5) 100%)",
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "radial-gradient(ellipse 60% 50% at 20% 80%, rgba(255,107,0,0.18) 0%, transparent 70%), radial-gradient(ellipse 40% 60% at 80% 20%, rgba(255,107,0,0.12) 0%, transparent 70%)",
              pointerEvents: "none",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "44%",
              left: "42%",
              transform: "translate(-50%, -50%)",
              zIndex: 2,
              pointerEvents: "none",
            }}
          >
            {[180, 130, 80].map((size, i) => (
              <div
                key={i}
                style={{
                  width: size,
                  height: size,
                  borderRadius: "50%",
                  border: `1.5px solid rgba(255,107,0,${0.3 + i * 0.25})`,
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%,-50%)",
                  animation: `pulse-ring 3s ease-in-out ${i * 0.5}s infinite`,
                }}
              />
            ))}
            <div
              style={{
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: "#FF6B00",
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%,-50%)",
                boxShadow:
                  "0 0 20px rgba(255,107,0,0.4), 0 0 40px rgba(255,107,0,0.4)",
              }}
            />
          </div>
          <div
            style={{
              position: "relative",
              zIndex: 3,
              display: "flex",
              flexDirection: "column",
              height: "100%",
            }}
          >
            <div
              style={{
                fontWeight: 600,
                fontSize: 18,
                letterSpacing: "0.12em",
                color: "#fff",
              }}
            >
              ROUVOO<span style={{ color: "#FF6B00" }}>.</span>
            </div>

            <div style={{ marginTop: "auto", marginBottom: 8 }}>
              <div
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontStyle: "italic",
                  fontSize: 15,
                  lineHeight: 1.6,
                  color: "rgba(255,255,255,0.55)",
                  letterSpacing: "0.04em",
                  marginBottom: 6,
                  textTransform: "uppercase",
                }}
              >
                {greetText}
              </div>
              <div
                className="text-5xl font-light text-white tracking-tight leading-none mb-2"
              >
                {FormatTime(now)}
              </div>
              <div
                style={{
                  fontSize: 15,
                  lineHeight: 1.6,
                  color: "rgba(255,255,255,0.55)",
                  fontWeight: 400,
                  letterSpacing: "0.03em",
                }}
              >
                {formatDate(now)}
              </div>
              <div style={{ marginTop: 28 }}>
                <p
                  className="font-serif italic text-2xl leading-relaxed text-white/85 font-normal whitespace-pre-line"
                >
                  {tagline}
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, marginTop: 28 }}>
                {SLIDES.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setSlideIdx(i)}
                    style={{
                      width: i === slideIdx ? 18 : 6,
                      height: 6,
                      borderRadius: i === slideIdx ? 3 : "50%",
                      background:
                        i === slideIdx ? "#FF6B00" : "rgba(255,255,255,0.25)",
                      border: "none",
                      cursor: "pointer",
                      padding: 0,
                      transition: "all 0.3s",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Main Content Area (Form) */}
        <div
          className="flex-1 w-full flex flex-col items-center justify-center p-4 py-8 sm:p-6 lg:p-12 relative overflow-y-auto"
        >
          {/* Mobile Header (Visible only on mobile/tablet) */}
          <div className="lg:hidden mb-8 text-center w-full max-w-2xl">
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-wide text-[#0f172a]">
              ROUVOO<span className="text-orange-500">.</span>
            </h1>
            <p className="mt-2 text-sm uppercase tracking-[0.2em] text-slate-500 italic">
              {greetText}
            </p>
            <div className="mt-4 text-5xl sm:text-6xl font-light text-[#0f172a] leading-none">
              {FormatTime(now)}
            </div>
            <p className="mt-3 text-sm sm:text-base text-slate-500">
              {formatDate(now)}
            </p>
          </div>

          <div
            className="w-full max-w-155 bg-white lg:bg-white/72 lg:backdrop-blur-xl border border-slate-200 lg:border-white/60 rounded-3xl lg:rounded-[28px] p-5 sm:p-7 lg:p-9 shadow-xl lg:shadow-2xl relative z-10"
          >
            <div style={{ marginBottom: 28 }}>
              <div
                className="text-3xl lg:text-[38px] font-bold leading-[1.1] text-[#0f172a] tracking-tight mb-1"
              >
                {headerContent.title}
              </div>
              <div style={{ fontSize: 15, lineHeight: 1.6, color: "#64748b" }}>
                {headerContent.sub}
              </div>
            </div>

            <div
              className="flex bg-slate-100 rounded-xl p-1 mb-7 gap-1"
            >
              {(["check-in", "check-out"] as Tab[]).map((t) => {
                const isActive = activeTab === t;
                const isIn = t === "check-in";
                return (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    className={`
                      flex-1 rounded-lg py-3 text-sm sm:text-[15px]
                      font-medium transition-all duration-300 cursor-pointer
                      ${
                        isActive
                          ? "bg-white shadow"
                          : "text-slate-500 hover:text-slate-700"
                      }
                    `}
                    style={{
                      color: isActive
                        ? isIn
                          ? "var(--color-success)"
                          : "var(--color-danger)"
                        : undefined,
                    }}
                  >
                    {isIn ? "✓  Check In" : "→  Check Out"}
                  </button>
                );
              })}
            </div>

            <div
              className="hidden lg:block absolute w-105 h-105 rounded-full bg-orange-500/8 blur-[120px] -top-30 -right-25 pointer-events-none"
            />
            <div
              className="hidden lg:block absolute w-105 h-105 rounded-full bg-orange-500/8 blur-[120px] -bottom-30 -left-25 pointer-events-none"
            />

            {activeTab === "check-in" ? <CheckInForm /> : <CheckOutForm />}
          </div>
        </div>
      </div>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@1,400;1,700&display=swap');
        @keyframes pulse-ring {
          0%, 100% { opacity: 0.5; transform: translate(-50%,-50%) scale(1); }
          50% { opacity: 1; transform: translate(-50%,-50%) scale(1.05); }
        }
      `}</style>
    </div>
  );
}