import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../context/AuthContext';
import { useGym } from '../context/GymContext';
import { FiShoppingBag, FiSearch, FiPlus, FiMinus, FiShoppingCart } from 'react-icons/fi';
import './ShopPage.css';

function ShopPage() {
  const { user } = useAuth();
  const { gym, gymId } = useGym();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [cart, setCart] = useState(new Map());
  const [showCheckout, setShowCheckout] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);

  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true);
      try {
        const productsRef = collection(db, 'products');
        const q = query(
          productsRef,
          where('gymId', '==', gymId),
          where('isActive', '==', true)
        );
        const snapshot = await getDocs(q);
        setProducts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error('Error fetching products:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, [gymId]);

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const categories = [...new Set(products.map((p) => p.category).filter(Boolean))];

  const addToCart = (productId) => {
    setCart((prev) => {
      const updated = new Map(prev);
      const current = updated.get(productId) || 0;
      updated.set(productId, current + 1);
      return updated;
    });
  };

  const removeFromCart = (productId) => {
    setCart((prev) => {
      const updated = new Map(prev);
      const current = updated.get(productId) || 0;
      if (current <= 1) {
        updated.delete(productId);
      } else {
        updated.set(productId, current - 1);
      }
      return updated;
    });
  };

  const getCartTotal = () => {
    let total = 0;
    cart.forEach((qty, productId) => {
      const product = products.find((p) => p.id === productId);
      if (product) total += product.price * qty;
    });
    return total;
  };

  const getCartItems = () => {
    const items = [];
    cart.forEach((qty, productId) => {
      const product = products.find((p) => p.id === productId);
      if (product) {
        items.push({ productId, name: product.name, qty, price: product.price });
      }
    });
    return items;
  };

  const handlePlaceOrder = async () => {
    if (cart.size === 0 || !user) return;
    
    // Check if membership is active
    if (user.role === 'member' && user.membershipStatus !== 'active') {
      alert('Your membership is not active. Please resolve your membership status to place orders.');
      return;
    }

    setOrdering(true);
    try {
      const items = getCartItems();
      const total = getCartTotal();
      const paymentsEnabled = gym?.features?.paymentsEnabled || false;

      await addDoc(collection(db, 'orders'), {
        gymId,
        userId: user.uid,
        items,
        total,
        paymentType: paymentsEnabled ? 'gateway' : 'cash',
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      setCart(new Map());
      setShowCheckout(false);
      setOrderSuccess(true);
      setTimeout(() => setOrderSuccess(false), 3000);
    } catch (err) {
      console.error('Error placing order:', err);
    } finally {
      setOrdering(false);
    }
  };

  const paymentsEnabled = gym?.features?.paymentsEnabled || false;
  const cartSize = Array.from(cart.values()).reduce((a, b) => a + b, 0);

  return (
    <div className="page-container">
      <h1 className="shop-title">
        <FiShoppingBag /> Shop
      </h1>

      {/* Search */}
      <div className="shop-search">
        <FiSearch className="search-icon" />
        <input
          type="text"
          className="form-input search-input"
          placeholder="Search products..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Success Toast */}
      {orderSuccess && (
        <div className="order-toast glass-card">
          ✓ Order placed successfully!
        </div>
      )}

      {/* Products */}
      {loading ? (
        <div className="empty-state">Loading products...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="empty-state">
          <FiShoppingBag size={32} />
          <p>No products available yet</p>
        </div>
      ) : (
        <>
          {categories.map((category) => {
            const categoryProducts = filteredProducts.filter(
              (p) => p.category === category
            );
            if (categoryProducts.length === 0) return null;
            return (
              <div key={category} className="shop-category">
                <h3 className="category-title">{category}</h3>
                <div className="products-grid">
                  {categoryProducts.map((product, index) => {
                    const cartQty = cart.get(product.id) || 0;
                    const outOfStock = product.stock !== undefined && product.stock <= 0;
                    return (
                      <div
                        key={product.id}
                        className="product-card glass-card"
                        style={{ animationDelay: `${index * 0.06}s` }}
                      >
                        {product.imageURL && (
                          <div className="product-image">
                            <img src={product.imageURL} alt={product.name} />
                          </div>
                        )}
                        <div className="product-info">
                          <h4 className="product-name">{product.name}</h4>
                          {product.description && (
                            <p className="product-desc">{product.description}</p>
                          )}
                          <div className="product-footer">
                            <span className="product-price">
                              ${(product.price || 0).toFixed(2)}
                            </span>
                            {outOfStock ? (
                              <span className="pill-badge danger">Out of Stock</span>
                            ) : cartQty > 0 ? (
                              <div className="qty-controls">
                                <button className="qty-btn" onClick={() => removeFromCart(product.id)}>
                                  <FiMinus size={14} />
                                </button>
                                <span className="qty-value">{cartQty}</span>
                                <button className="qty-btn" onClick={() => addToCart(product.id)}>
                                  <FiPlus size={14} />
                                </button>
                              </div>
                            ) : (
                              <button
                                className="add-btn gradient-btn"
                                onClick={() => addToCart(product.id)}
                              >
                                <FiPlus size={14} /> Add
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Products without category */}
          {filteredProducts.filter((p) => !p.category).length > 0 && (
            <div className="shop-category">
              <h3 className="category-title">Other</h3>
              <div className="products-grid">
                {filteredProducts
                  .filter((p) => !p.category)
                  .map((product, index) => {
                    const cartQty = cart.get(product.id) || 0;
                    const outOfStock = product.stock !== undefined && product.stock <= 0;
                    return (
                      <div
                        key={product.id}
                        className="product-card glass-card"
                        style={{ animationDelay: `${index * 0.06}s` }}
                      >
                        <div className="product-info">
                          <h4 className="product-name">{product.name}</h4>
                          <div className="product-footer">
                            <span className="product-price">
                              ${(product.price || 0).toFixed(2)}
                            </span>
                            {outOfStock ? (
                              <span className="pill-badge danger">Out of Stock</span>
                            ) : cartQty > 0 ? (
                              <div className="qty-controls">
                                <button className="qty-btn" onClick={() => removeFromCart(product.id)}>
                                  <FiMinus size={14} />
                                </button>
                                <span className="qty-value">{cartQty}</span>
                                <button className="qty-btn" onClick={() => addToCart(product.id)}>
                                  <FiPlus size={14} />
                                </button>
                              </div>
                            ) : (
                              <button
                                className="add-btn gradient-btn"
                                onClick={() => addToCart(product.id)}
                              >
                                <FiPlus size={14} /> Add
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Cart Bar */}
      {cartSize > 0 && (
        <div className="cart-bar glass-card" onClick={() => setShowCheckout(true)}>
          <div className="cart-bar-info">
            <FiShoppingCart size={18} />
            <span>{cartSize} item{cartSize > 1 ? 's' : ''}</span>
          </div>
          <span className="cart-bar-total">${getCartTotal().toFixed(2)}</span>
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div className="checkout-overlay" onClick={() => setShowCheckout(false)}>
          <div className="checkout-modal glass-card" onClick={(e) => e.stopPropagation()}>
            <h3 className="checkout-title">Order Summary</h3>
            <div className="checkout-items">
              {getCartItems().map((item) => (
                <div key={item.productId} className="checkout-item">
                  <span>{item.name} × {item.qty}</span>
                  <span>${(item.price * item.qty).toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div className="checkout-total">
              <span>Total</span>
              <span className="total-amount">${getCartTotal().toFixed(2)}</span>
            </div>
            <p className="checkout-payment-note">
              {paymentsEnabled
                ? 'Payment will be processed at the front desk'
                : 'Pay at the front desk when you pick up your order'}
            </p>
            <button
              className="gradient-btn checkout-btn"
              onClick={handlePlaceOrder}
              disabled={ordering}
            >
              {ordering
                ? 'Placing Order...'
                : paymentsEnabled
                ? 'Place Order'
                : 'Request to Buy'}
            </button>
            <button
              className="gradient-btn-outline cancel-checkout-btn"
              onClick={() => setShowCheckout(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ShopPage;
