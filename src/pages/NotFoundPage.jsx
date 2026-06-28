import { Link } from 'react-router-dom';
import './NotFoundPage.css';

/**
 * 404 — Page Not Found.
 * Shown for any unmatched route.
 */
function NotFoundPage() {
  return (
    <div className="not-found-page page-container">
      <div className="glass-card not-found-card">
        <h1 className="not-found-code">404</h1>
        <h2 className="not-found-title">Page Not Found</h2>
        <p className="not-found-message">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link to="/" className="gradient-btn not-found-home-btn">
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default NotFoundPage;
