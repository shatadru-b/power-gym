import { useState, useEffect } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiCreditCard, FiPause, FiPlay, FiCalendar, FiShield } from 'react-icons/fi';
import './MembershipPage.css';

const TIER_PRICING = {
  premium: '$49.00/mo',
  basic: '$29.00/mo',
};

function formatDate(dateVal) {
  if (!dateVal) return '—';
  const d = dateVal.toDate ? dateVal.toDate() : new Date(dateVal);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function MembershipPage() {
  const { user } = useAuth();
  const { gym } = useGym();
  const [memberData, setMemberData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMember = async () => {
      if (!user) return;
      setLoading(true);
      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          setMemberData({ id: userDoc.id, ...userDoc.data() });
        }
      } catch (err) {
        console.error('Error fetching membership:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMember();
  }, [user]);

  const handleTogglePause = async () => {
    if (!memberData) return;

    if (!['active', 'paused'].includes(memberData.membershipStatus)) {
      alert('Your membership status cannot be changed manually. Please contact support.');
      return;
    }

    const newStatus =
      memberData.membershipStatus === 'active' ? 'paused' : 'active';

    try {
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, { membershipStatus: newStatus });
      setMemberData((prev) => ({ ...prev, membershipStatus: newStatus }));
    } catch (err) {
      console.error('Error toggling membership:', err);
    }
  };

  const handleUpdateCard = () => {
    alert('Payment integration coming soon');
  };

  if (loading) {
    return (
      <div className="page-container">
        <h1 className="membership-title">My Membership</h1>
        <div className="empty-state">
          <p>Loading membership...</p>
        </div>
      </div>
    );
  }

  const tier = memberData?.membershipTier || 'premium';
  const status = memberData?.membershipStatus || 'active';
  const memberName = memberData?.displayName || user?.displayName || 'Member';
  const memberSince = formatDate(memberData?.createdAt);
  const validUntil = formatDate(memberData?.membershipExpiry);
  const memberId = memberData?.memberId || `PG-${user?.uid?.slice(0, 6).toUpperCase()}`;
  const pricing = TIER_PRICING[tier] || TIER_PRICING.premium;

  // Compute next billing date (mock: 30 days from today)
  const nextBilling = new Date();
  nextBilling.setDate(nextBilling.getDate() + 30);
  const nextBillingStr = nextBilling.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="page-container">
      <h1 className="membership-title">My Membership</h1>

      {/* Membership Pass Card */}
      <div className="membership-pass glass-card">
        <div className="pass-brand">{gym.name}</div>
        <div className="pass-tier">
          Power {tier.charAt(0).toUpperCase() + tier.slice(1)} Pass
        </div>

        <div className="pass-details">
          <div className="pass-detail-item">
            <label>Member</label>
            <p>{memberName}</p>
          </div>
          <div className="pass-detail-item">
            <label>Status</label>
            <p>
              <span className={`status-badge ${status}`}>
                <span className="status-dot" />
                {status.toUpperCase()}
              </span>
            </p>
          </div>
          <div className="pass-detail-item">
            <label>Membership ID</label>
            <p>{memberId}</p>
          </div>
          <div className="pass-detail-item">
            <label>Valid Until</label>
            <p>{validUntil}</p>
          </div>
          <div className="pass-detail-item">
            <label>Member Since</label>
            <p>{memberSince}</p>
          </div>
        </div>
      </div>

      {/* Billing Details */}
      <div className="profile-section">
        <div className="card-section-title">Billing Details</div>
        <div className="billing-card glass-card">
          <div className="billing-row">
            <span className="label">
              <FiCreditCard size={15} />
              Next Payment
            </span>
            <span className="value">{pricing}</span>
          </div>
          <div className="billing-row">
            <span className="label">
              <FiCalendar size={15} />
              Next Billing Date
            </span>
            <span className="value">{nextBillingStr}</span>
          </div>
        </div>
      </div>

      {/* Payment Method */}
      <div className="profile-section">
        <div className="card-section-title">Payment Method</div>
        <div className="payment-card glass-card">
          <div className="billing-row">
            <span className="label">
              <FiShield size={15} />
              Visa •••• 4242
            </span>
            <span className="value">Expires 08/26</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="action-buttons">
        <button
          className={`action-btn ${status === 'active' ? 'pause' : 'resume'}`}
          onClick={handleTogglePause}
        >
          {status === 'active' ? (
            <>
              <FiPause size={16} /> Pause
            </>
          ) : (
            <>
              <FiPlay size={16} /> Resume
            </>
          )}
        </button>
        <button className="action-btn update" onClick={handleUpdateCard}>
          <FiCreditCard size={16} /> Update Card
        </button>
      </div>
    </div>
  );
}

export default MembershipPage;
