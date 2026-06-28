import { useState, useEffect } from 'react';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';
import { useGym } from '../../context/GymContext';
import {
  FiPackage,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiChevronLeft,
  FiX,
} from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';
import './ProductsPage.css';

function ProductsPage() {
  const { user } = useAuth();
  const { gymId } = useGym();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    price: '',
    category: 'Supplements',
    stock: '',
    description: '',
    imageURL: '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const CATEGORIES = ['Supplements', 'Apparel', 'Accessories', 'Equipment', 'Beverages', 'Other'];

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'products'),
        where('gymId', '==', gymId)
      );
      const snapshot = await getDocs(q);
      setProducts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('Error fetching products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [gymId]);

  const resetForm = () => {
    setFormData({
      name: '',
      price: '',
      category: 'Supplements',
      stock: '',
      description: '',
      imageURL: '',
    });
    setImageFile(null);
    setEditingProduct(null);
    setShowForm(false);
  };

  const handleEdit = (product) => {
    setFormData({
      name: product.name || '',
      price: String(product.price || ''),
      category: product.category || 'Supplements',
      stock: String(product.stock ?? ''),
      description: product.description || '',
      imageURL: product.imageURL || '',
    });
    setImageFile(null);
    setEditingProduct(product);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.price) return;
    setSaving(true);
    try {
      const data = {
        name: formData.name.trim(),
        price: parseFloat(formData.price),
        category: formData.category,
        stock: formData.stock ? parseInt(formData.stock, 10) : null,
        description: formData.description.trim(),
        gymId,
        isActive: true,
      };

      let finalImageURL = formData.imageURL;
      if (imageFile) {
        const storageRef = ref(storage, `product-images/${gymId}_${Date.now()}_${imageFile.name}`);
        const snapshot = await uploadBytes(storageRef, imageFile);
        finalImageURL = await getDownloadURL(snapshot.ref);
      }
      data.imageURL = finalImageURL || null;

      if (editingProduct) {
        await updateDoc(doc(db, 'products', editingProduct.id), data);
      } else {
        data.createdAt = serverTimestamp();
        await addDoc(collection(db, 'products'), data);
      }

      resetForm();
      await fetchProducts();
    } catch (err) {
      console.error('Error saving product:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product) => {
    try {
      await updateDoc(doc(db, 'products', product.id), {
        isActive: !product.isActive,
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, isActive: !p.isActive } : p
        )
      );
    } catch (err) {
      console.error('Error toggling product:', err);
    }
  };

  const handleDelete = async (productId) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      setProducts((prev) => prev.filter((p) => p.id !== productId));
    } catch (err) {
      console.error('Error deleting product:', err);
    }
  };

  return (
    <div className="page-container">
      <div className="admin-header">
        <button className="back-btn" onClick={() => navigate('/admin')}>
          <FiChevronLeft size={20} />
        </button>
        <h1 className="admin-title">
          <FiPackage /> Products
        </h1>
        <button
          className="gradient-btn add-btn-circle"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
        >
          <FiPlus size={16} />
        </button>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <form className="glass-card product-form" onSubmit={handleSubmit}>
          <div className="form-header">
            <h3>{editingProduct ? 'Edit Product' : 'Add Product'}</h3>
            <button type="button" className="close-btn" onClick={resetForm}>
              <FiX size={18} />
            </button>
          </div>
          <div className="form-group">
            <label>Product Name</label>
            <input
              className="form-input"
              placeholder="e.g. Whey Protein"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Price ($)</label>
              <input
                className="form-input"
                type="number"
                step="0.01"
                min="0"
                placeholder="29.99"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>Stock</label>
              <input
                className="form-input"
                type="number"
                min="0"
                placeholder="50"
                value={formData.stock}
                onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
              />
            </div>
          </div>
          <div className="form-group">
            <label>Category</label>
            <select
              className="form-input"
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              className="form-input textarea"
              placeholder="Brief product description..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
            />
          </div>
          <div className="form-group">
            <label>Product Image</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {(formData.imageURL || imageFile) ? (
                <img 
                  src={imageFile ? URL.createObjectURL(imageFile) : formData.imageURL} 
                  alt="Preview" 
                  style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '8px' }} 
                />
              ) : (
                <div style={{ width: '60px', height: '60px', background: 'rgba(0,0,0,0.05)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)' }}>
                  <FiPackage />
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setImageFile(e.target.files[0]);
                  }
                }}
                disabled={saving}
              />
            </div>
          </div>
          <button type="submit" className="gradient-btn" disabled={saving}>
            {saving
              ? 'Saving...'
              : editingProduct
              ? 'Update Product'
              : 'Add Product'}
          </button>
        </form>
      )}

      {/* Product List */}
      {loading ? (
        <div className="empty-state">Loading products...</div>
      ) : products.length === 0 ? (
        <div className="empty-state">
          <FiPackage size={32} />
          <p>No products yet. Add your first product!</p>
        </div>
      ) : (
        <div className="products-list">
          {products.map((product, index) => (
            <div
              key={product.id}
              className={`product-admin-card glass-card ${!product.isActive ? 'inactive' : ''}`}
              style={{ animationDelay: `${index * 0.06}s` }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                {product.imageURL ? (
                  <img 
                    src={product.imageURL} 
                    alt={product.name} 
                    style={{ width: '60px', height: '60px', objectFit: 'cover', borderRadius: '8px', flexShrink: 0 }} 
                  />
                ) : (
                  <div style={{ width: '60px', height: '60px', background: 'rgba(0,0,0,0.05)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)', flexShrink: 0 }}>
                    <FiPackage size={24} />
                  </div>
                )}
                <div className="product-admin-info" style={{ flex: 1 }}>
                  <div className="product-admin-header">
                    <h3 className="product-admin-name">{product.name}</h3>
                    <span
                      className={`pill-badge ${product.isActive ? 'success' : 'danger'}`}
                    >
                      {product.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                <div className="product-admin-meta">
                  <span className="product-admin-price">
                    ${(product.price || 0).toFixed(2)}
                  </span>
                  <span className="product-admin-category">
                    {product.category || 'Other'}
                  </span>
                  {product.stock !== null && product.stock !== undefined && (
                    <span className="product-admin-stock">
                      Stock: {product.stock}
                    </span>
                  )}
                </div>
              </div>
              </div>
              <div className="product-admin-actions">
                <button className="icon-btn" onClick={() => handleEdit(product)}>
                  <FiEdit2 size={16} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => handleToggleActive(product)}
                >
                  {product.isActive ? '⏸' : '▶'}
                </button>
                <button
                  className="icon-btn danger"
                  onClick={() => handleDelete(product.id)}
                >
                  <FiTrash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default ProductsPage;
