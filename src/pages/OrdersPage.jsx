import { useState, useEffect } from 'react';
import { collection, query, where, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiPackage, FiClock, FiChevronLeft } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import './OrdersPage.css';

function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const STATUS_STYLES = {
  pending: 'warning',
  fulfilled: 'success',
  cancelled: 'danger',
};

function OrdersPage() {
  const { user } = useAuth();
  const { gymId } = useGym();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    const fetchOrders = async () => {
      setLoading(true);
      try {
        const ordersRef = collection(db, 'orders');
        const q = query(
          ordersRef,
          where('userId', '==', user.uid),
          where('gymId', '==', gymId),
          orderBy('createdAt', 'desc')
        );
        const snapshot = await getDocs(q);
        setOrders(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('Error fetching orders:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, [user, gymId]);

  return (
    <div className="page-container">
      <div className="orders-header">
        <button className="back-btn" onClick={() => navigate('/shop')}>
          <FiChevronLeft size={20} />
        </button>
        <h1 className="orders-title">My Orders</h1>
      </div>

      {loading ? (
        <div className="empty-state">Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <FiPackage size={32} />
          <p>No orders yet</p>
        </div>
      ) : (
        <div className="orders-list">
          {orders.map((order, index) => (
            <div
              key={order.id}
              className="order-card glass-card"
              style={{ animationDelay: `${index * 0.08}s` }}
            >
              <div className="order-card-header">
                <div className="order-date">
                  <FiClock size={13} />
                  {formatDate(order.createdAt)}
                </div>
                <span className={`pill-badge ${STATUS_STYLES[order.status] || ''}`}>
                  {order.status}
                </span>
              </div>
              <div className="order-items">
                {(order.items || []).map((item, i) => (
                  <div key={i} className="order-item-row">
                    <span>
                      {item.name} × {item.qty}
                    </span>
                    <span>${(item.price * item.qty).toFixed(2)}</span>
                  </div>
                ))}
              </div>
              <div className="order-total">
                <span>Total</span>
                <span className="order-total-amount">
                  ${(order.total || 0).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default OrdersPage;
