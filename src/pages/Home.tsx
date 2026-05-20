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
        style={{
          width: "100%",
          height: "100vh",
          display: "flex",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "42%",
            flexShrink: 0,
            position: "relative",
            display: "flex",
            flexDirection: "column",
            padding: "36px 40px",
            overflow: "hidden",
          }}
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
                style={{
                  fontSize: 42,
                  fontWeight: 300,
                  color: "#fff",
                  letterSpacing: "-0.02em",
                  lineHeight: 1,
                  marginBottom: 6,
                }}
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
                  style={{
                    fontFamily: "'Playfair Display', Georgia, serif",
                    fontStyle: "italic",
                    fontSize: 22,
                    lineHeight: 1.4,
                    color: "rgba(255,255,255,0.85)",
                    fontWeight: 400,
                    whiteSpace: "pre-line",
                  }}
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
        <div
          style={{
            flex: 1,
            background:
              "radial-gradient(circle at top right, rgba(255,107,0,0.06), transparent 25%), #f8fafc",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "48px 52px",
            position: "relative",
            overflowY: "auto",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "620px",
              margin: "0 auto",
              background: "rgba(255,255,255,0.72)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              border: "1px solid rgba(255,255,255,0.6)",
              borderRadius: "28px",
              padding: "36px",
              boxShadow:
                "0 20px 60px rgba(15,23,42,0.08), 0 8px 24px rgba(15,23,42,0.04)",
            }}
          >
            {/* Header */}
            {/* <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 14px",
                borderRadius: 999,
                background: "rgba(16,185,129,0.08)",
                color: "#059669",
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 22,
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: "#10b981",
                }}
              />
              Attendance Portal
            </div> */}
            <div style={{ marginBottom: 28 }}>
              <div
                style={{
                  fontSize: 38,
                  fontWeight: 700,
                  lineHeight: 1.1,
                  color: "#0f172a",
                  letterSpacing: "-0.02em",
                  marginBottom: 5,
                }}
              >
                {headerContent.title}
              </div>
              <div style={{ fontSize: 15, lineHeight: 1.6, color: "#64748b" }}>
                {headerContent.sub}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                background: "rgba(226,232,240,0.45)",
                borderRadius: 10,
                padding: 4,
                marginBottom: 28,
                gap: 4,
              }}
            >
              {(["check-in", "check-out"] as Tab[]).map((t) => {
                const isActive = activeTab === t;
                const isIn = t === "check-in";
                return (
                  <button
                    key={t}
                    onClick={() => setActiveTab(t)}
                    style={{
                      flex: 1,
                      padding: "8px 0",
                      border: "none",
                      borderRadius: 7,
                      fontFamily: "var(--font-body)",
                      fontSize: 15,
                      lineHeight: 1.6,
                      fontWeight: 500,
                      cursor: "pointer",
                      transition: "all 0.25s",
                      transform: isActive
                        ? "translateY(-1px)"
                        : "translateY(0)",
                      background: isActive
                        ? "linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)"
                        : "transparent",
                      color: isActive
                        ? isIn
                          ? "var(--color-success)"
                          : "var(--color-danger)"
                        : "#64748b",
                      boxShadow: isActive
                        ? "0 10px 25px rgba(15,23,42,0.08)"
                        : "none",
                    }}
                  >
                    {isIn ? "✓  Check In" : "→  Check Out"}
                  </button>
                );
              })}
            </div>
            <div
              style={{
                position: "absolute",
                width: 420,
                height: 420,
                borderRadius: "50%",
                background: "rgba(255,107,0,0.08)",
                filter: "blur(120px)",
                top: -120,
                right: -100,
                pointerEvents: "none",
              }}
            />
            <div
              style={{
                position: "absolute",
                width: 420,
                height: 420,
                borderRadius: "50%",
                background: "rgba(255,107,0,0.08)",
                filter: "blur(120px)",
                bottom: -120,
                left: -100,
                pointerEvents: "none",
              }}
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
