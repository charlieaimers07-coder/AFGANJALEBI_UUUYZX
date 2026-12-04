import { useEffect } from "react";
import "./WelcomePopup.css";

type Props = {
  onClose: () => void;
};

const CHANNEL_URL = "https://whatsapp.com/channel/0029Vb9L2zTKLaHgbkI4Y705"; // yahan apna channel link daalo

export default function WelcomePopup({ onClose }: Props) {
  // Escape dabane par band ho jaye
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="wp-overlay" onClick={onClose}>
      <div className="wp-card" onClick={(e) => e.stopPropagation()}>
        <button className="wp-close" onClick={onClose} aria-label="Close">✕</button>

        <h3 className="wp-title">📢 Dhayan Dijiye</h3>
        <div className="wp-msg">
          Namaskar ! Hamari website par aapka swagat hai. Aage badhne se pehle !
        </div>

        <hr className="wp-hr" />

        <h4 className="wp-sub">Apna Channel Join Karlijiye</h4>
        <p className="wp-note">Latest Updates Aapko Yahi milengi.</p>

        <a
          className="wp-btn"
          href={CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
        >
          Join Channel
        </a>
      </div>
    </div>
  );
}
