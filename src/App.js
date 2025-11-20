import React, { useState, useEffect, useRef } from "react";
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import {
  getFirestore,
  collection,
  addDoc,
  setDoc,
  query,
  onSnapshot,
  deleteDoc,
  doc,
} from "firebase/firestore";
import {
  Shirt,
  Scissors,
  Plus,
  Trash2,
  User,
  LayoutGrid,
  Ruler,
  Lock,
  Unlock,
  Camera,
  Move,
  Maximize,
  RotateCcw,
  Image as ImageIcon,
} from "lucide-react";

// =================================================================
// 🔴 請將下方的設定替換成你自己的 Firebase 設定
// =================================================================
const firebaseConfig = {
  apiKey: "AIzaSyBwg0ZSzca7jZDxpPmcPX8WAmOibFvXkl4",
  authDomain: "wardrobe-app-7a77d.firebaseapp.com",
  projectId: "wardrobe-app-7a77d",
  storageBucket: "wardrobe-app-7a77d.firebasestorage.app",
  messagingSenderId: "616964421004",
  appId: "1:616964421004:web:122afd0be42c4c0a2692a9",
  measurementId: "G-5RCKQSM4CT",
};

// 預設 Logo
const DEFAULT_LOGO = "https://placehold.co/200x60/4f46e5/ffffff?text=MY+BRAND";

// 初始化 Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// 設定一個固定的 App ID
const appId = "my-brand-wardrobe";

// --- 尺寸計算邏輯 ---
const calculateSize = (height, weight) => {
  if (!height || !weight) return "請輸入數據";
  const h = height / 100;
  const bmi = weight / (h * h);
  let size = "M";
  if (bmi < 18.5) size = "XS/S";
  else if (bmi < 24) size = "M/L";
  else if (bmi < 27) size = "XL";
  else size = "2XL+";
  return `${size} (BMI: ${bmi.toFixed(1)})`;
};

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("wardrobe");
  const [clothes, setClothes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentLogo, setCurrentLogo] = useState(DEFAULT_LOGO);
  const [isAdmin, setIsAdmin] = useState(false);
  const ADMIN_PASSWORD = "po781266";

  const [profile, setProfile] = useState({ height: "", weight: "" });
  const [outfit, setOutfit] = useState({ top: null, bottom: null });

  // --- AR 試穿相關狀態 ---
  const [modelImage, setModelImage] = useState(null); // 本人照片
  const [activeLayer, setActiveLayer] = useState("top"); // 目前正在調整哪一層 (top 或 bottom)
  // 衣服的位置與大小設定
  const [adjustments, setAdjustments] = useState({
    top: { x: 50, y: 30, scale: 1, rotate: 0 },
    bottom: { x: 50, y: 60, scale: 1, rotate: 0 },
  });

  // 1. 身份驗證
  useEffect(() => {
    signInAnonymously(auth).catch(console.error);
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      const savedProfile = localStorage.getItem("user_profile");
      if (savedProfile) setProfile(JSON.parse(savedProfile));
      // 嘗試讀取暫存的模特照
      const savedModel = localStorage.getItem("user_model_photo");
      if (savedModel) setModelImage(savedModel);
    });
    return () => unsubscribe();
  }, []);

  // 2. 監聽資料庫
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "artifacts", appId, "public", "data", "clothes")
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loadedClothes = snapshot.docs
          .map((doc) => ({ id: doc.id, ...doc.data() }))
          .filter((item) => item.category !== "shoes");
        setClothes(loadedClothes);
        setLoading(false);
      },
      (error) => console.error(error)
    );
    return () => unsubscribe();
  }, [user]);

  // 3. 監聽 Logo
  useEffect(() => {
    if (!user) return;
    const docRef = doc(
      db,
      "artifacts",
      appId,
      "public",
      "data",
      "settings",
      "branding"
    );
    const unsubscribe = onSnapshot(
      docRef,
      (docSnap) => {
        if (docSnap.exists() && docSnap.data().logoImage) {
          setCurrentLogo(docSnap.data().logoImage);
        } else {
          setCurrentLogo(DEFAULT_LOGO);
        }
      },
      (error) => console.error(error)
    );
    return () => unsubscribe();
  }, [user]);

  const toggleAdmin = () => {
    if (isAdmin) {
      setIsAdmin(false);
      alert("已登出");
    } else {
      const pwd = prompt(`請輸入管理員密碼`);
      if (pwd === ADMIN_PASSWORD) setIsAdmin(true);
    }
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      await setDoc(
        doc(db, "artifacts", appId, "public", "data", "settings", "branding"),
        {
          logoImage: reader.result,
          updatedAt: new Date().toISOString(),
        }
      );
      alert("Logo 更新成功！");
    };
    reader.readAsDataURL(file);
  };

  // --- 處理模特兒照片上傳 ---
  const handleModelUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setModelImage(reader.result);
      localStorage.setItem("user_model_photo", reader.result); // 存在本地就好，不用上傳雲端
    };
    reader.readAsDataURL(file);
  };

  // --- 調整衣服位置 ---
  const updateAdjustment = (key, value) => {
    setAdjustments((prev) => ({
      ...prev,
      [activeLayer]: { ...prev[activeLayer], [key]: parseFloat(value) },
    }));
  };

  const handleAddCloth = async (newCloth) => {
    if (!user) return;
    await addDoc(
      collection(db, "artifacts", appId, "public", "data", "clothes"),
      {
        ...newCloth,
        createdAt: new Date().toISOString(),
      }
    );
    setView("wardrobe");
  };

  const handleDeleteCloth = async (id) => {
    if (!confirm("確定下架？")) return;
    await deleteDoc(
      doc(db, "artifacts", appId, "public", "data", "clothes", id)
    );
  };

  const handleUpdateProfile = (key, value) => {
    const newProfile = { ...profile, [key]: value };
    setProfile(newProfile);
    localStorage.setItem("user_profile", JSON.stringify(newProfile));
  };

  // Tailwind
  useEffect(() => {
    const link = document.createElement("link");
    link.href =
      "https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css";
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }, []);

  if (loading)
    return (
      <div className="flex items-center justify-center h-screen text-gray-500">
        載入中...
      </div>
    );

  return (
    <div className="flex flex-col h-screen bg-gray-50 text-gray-800 font-sans overflow-hidden">
      {/* Header */}
      <header className="bg-white shadow-sm p-3 z-10 flex justify-between items-center relative h-14 flex-none">
        <div className="w-8"></div>
        <div className="flex items-center justify-center relative group">
          <img
            src={currentLogo}
            alt="Brand Logo"
            className="h-7 object-contain"
          />
          {isAdmin && (
            <>
              <label
                htmlFor="logo-upload"
                className="absolute -inset-2 flex items-center justify-center bg-black/50 text-white text-xs rounded cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Camera size={16} className="mr-1" /> 更換
              </label>
              <input
                id="logo-upload"
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
            </>
          )}
        </div>
        <button
          onClick={toggleAdmin}
          className="text-gray-300 hover:text-indigo-600 p-1"
        >
          {isAdmin ? (
            <Unlock size={20} className="text-indigo-600" />
          ) : (
            <Lock size={20} />
          )}
        </button>
      </header>

      {/* Main */}
      <main className="flex-1 overflow-y-auto p-4 pb-24 min-h-0">
        {view === "wardrobe" && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">
                {isAdmin ? "衣櫥管理" : "本季新款"} ({clothes.length})
              </h2>
              {isAdmin && (
                <button
                  onClick={() => setView("upload")}
                  className="bg-indigo-600 text-white px-3 py-1.5 rounded-full text-sm flex items-center gap-1 shadow-lg"
                >
                  <Plus size={16} /> 上架
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              {clothes.map((item) => (
                <div
                  key={item.id}
                  className="bg-white p-2 rounded-xl shadow-sm relative"
                >
                  <div className="bg-gray-100 rounded-lg h-40 flex items-center justify-center relative">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-contain p-1"
                    />
                    <span className="absolute top-1 right-1 bg-black/50 text-white text-xs px-1 rounded">
                      {item.category === "top" ? "上衣" : "下著"}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mt-2">
                    <span className="font-medium text-sm truncate w-16">
                      {item.name}
                    </span>
                    {isAdmin && (
                      <button
                        onClick={() => handleDeleteCloth(item.id)}
                        className="text-gray-400 hover:text-red-500"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      setOutfit((prev) => ({ ...prev, [item.category]: item }));
                      setView("outfit");
                    }}
                    className="w-full mt-2 bg-indigo-50 text-indigo-600 text-xs py-1.5 rounded"
                  >
                    試穿
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === "upload" && (
          <UploadView
            onCancel={() => setView("wardrobe")}
            onUpload={handleAddCloth}
          />
        )}

        {/* --- AR 試穿介面 --- */}
        {view === "outfit" && (
          <div className="h-full flex flex-col min-h-0">
            <div className="flex justify-between items-center mb-2 flex-none">
              <h2 className="text-base font-semibold">合成試穿</h2>
              <label className="text-xs bg-gray-200 px-2 py-1 rounded flex items-center gap-1 cursor-pointer hover:bg-gray-300">
                <ImageIcon size={14} /> {modelImage ? "更換照片" : "上傳全身照"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleModelUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* 畫布區域 */}
            <div className="flex-none relative w-full h-[350px] bg-gray-100 rounded-lg overflow-hidden border border-gray-300">
              {modelImage ? (
                <img
                  src={modelImage}
                  className="w-full h-full object-cover opacity-90"
                  alt="User Model"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                  <User size={48} className="mb-2 opacity-20" />
                  <p className="text-sm">請上傳您的全身照片</p>
                  <p className="text-xs mt-1">衣服將會疊加在照片上</p>
                </div>
              )}

              {/* 衣服圖層 (使用 absolute 定位) */}
              {outfit.top && (
                <img
                  src={outfit.top.image}
                  className="absolute transition-all select-none cursor-move"
                  style={{
                    left: `${adjustments.top.x}%`,
                    top: `${adjustments.top.y}%`,
                    width: "50%", // 基準寬度
                    transform: `translate(-50%, -50%) scale(${adjustments.top.scale})`,
                    border:
                      activeLayer === "top" ? "2px dashed #4f46e5" : "none",
                    zIndex: 20,
                  }}
                  onClick={() => setActiveLayer("top")}
                />
              )}
              {outfit.bottom && (
                <img
                  src={outfit.bottom.image}
                  className="absolute transition-all select-none cursor-move"
                  style={{
                    left: `${adjustments.bottom.x}%`,
                    top: `${adjustments.bottom.y}%`,
                    width: "50%",
                    transform: `translate(-50%, -50%) scale(${adjustments.bottom.scale})`,
                    border:
                      activeLayer === "bottom" ? "2px dashed #4f46e5" : "none",
                    zIndex: 10,
                  }}
                  onClick={() => setActiveLayer("bottom")}
                />
              )}

              {/* 提示：沒有衣服時顯示 */}
              {!outfit.top && !outfit.bottom && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="bg-black/50 text-white px-3 py-1 rounded-full text-xs">
                    請從下方選擇衣服
                  </span>
                </div>
              )}
            </div>

            {/* 控制面板 */}
            <div className="mt-2 bg-white border border-gray-200 rounded-lg p-2 flex-none shadow-sm">
              <div className="flex gap-2 mb-2 border-b pb-2">
                <button
                  onClick={() => setActiveLayer("top")}
                  className={`flex-1 text-xs py-1 rounded ${
                    activeLayer === "top"
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  調整上衣
                </button>
                <button
                  onClick={() => setActiveLayer("bottom")}
                  className={`flex-1 text-xs py-1 rounded ${
                    activeLayer === "bottom"
                      ? "bg-indigo-600 text-white"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  調整下著
                </button>
              </div>

              {/* 控制桿 */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <Move size={14} className="text-gray-400" />
                  <span className="w-6">水平</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={adjustments[activeLayer].x}
                    onChange={(e) => updateAdjustment("x", e.target.value)}
                    className="flex-1"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Move size={14} className="text-gray-400 rotate-90" />
                  <span className="w-6">垂直</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={adjustments[activeLayer].y}
                    onChange={(e) => updateAdjustment("y", e.target.value)}
                    className="flex-1"
                  />
                </div>
                <div className="flex items-center gap-2 col-span-2">
                  <Maximize size={14} className="text-gray-400" />
                  <span className="w-6">大小</span>
                  <input
                    type="range"
                    min="0.1"
                    max="3"
                    step="0.1"
                    value={adjustments[activeLayer].scale}
                    onChange={(e) => updateAdjustment("scale", e.target.value)}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            {/* 衣服選單 */}
            <div className="mt-2 flex-1 min-h-0 flex flex-col">
              <div className="overflow-y-auto flex-1 pb-20">
                <div className="grid grid-cols-4 gap-2">
                  {clothes.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setOutfit((prev) => ({ ...prev, [c.category]: c }));
                        setActiveLayer(c.category); // 自動切換控制到該層
                      }}
                      className={`aspect-square rounded border p-1 bg-white ${
                        outfit[c.category]?.id === c.id
                          ? "border-indigo-500 ring-2 ring-indigo-200"
                          : "border-gray-200"
                      }`}
                    >
                      <img
                        src={c.image}
                        className="w-full h-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {view === "profile" && (
          <div className="bg-white p-6 rounded-xl shadow-sm">
            <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Ruler size={20} /> 我的尺寸
            </h2>
            <div className="space-y-4">
              <input
                type="number"
                value={profile.height}
                onChange={(e) => handleUpdateProfile("height", e.target.value)}
                className="w-full p-3 bg-gray-50 rounded-lg border"
                placeholder="身高 (cm)"
              />
              <input
                type="number"
                value={profile.weight}
                onChange={(e) => handleUpdateProfile("weight", e.target.value)}
                className="w-full p-3 bg-gray-50 rounded-lg border"
                placeholder="體重 (kg)"
              />
              <div className="text-center pt-4">
                <p className="text-gray-500 text-sm">建議尺寸</p>
                <p className="text-3xl font-bold text-indigo-600">
                  {calculateSize(profile.height, profile.weight)}
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Nav */}
      <nav className="bg-white border-t border-gray-200 pb-safe flex-none">
        <div className="flex justify-around h-16 items-center">
          <NavBtn
            icon={<LayoutGrid size={24} />}
            label="款式"
            active={view === "wardrobe"}
            onClick={() => setView("wardrobe")}
          />
          <NavBtn
            icon={<Shirt size={24} />}
            label="試穿"
            active={view === "outfit"}
            onClick={() => setView("outfit")}
          />
          <NavBtn
            icon={<User size={24} />}
            label="尺寸"
            active={view === "profile"}
            onClick={() => setView("profile")}
          />
        </div>
      </nav>
    </div>
  );
}

function NavBtn({ icon, label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${
        active ? "text-indigo-600" : "text-gray-400"
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  );
}

function UploadView({ onCancel, onUpload }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("top");
  const [imageUrl, setImageUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file || file.size > 500000) return alert("圖片太大 (請小於 500KB)");
    setLoading(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImageUrl(reader.result);
      setLoading(false);
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="bg-white p-6 rounded-xl">
      <h2 className="mb-4 font-bold">上架新商品</h2>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {["top", "bottom"].map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`flex-1 py-2 border rounded ${
                category === c
                  ? "bg-indigo-50 text-indigo-600 border-indigo-600"
                  : ""
              }`}
            >
              {c === "top" ? "上衣" : "下著"}
            </button>
          ))}
        </div>
        <input type="file" onChange={handleFile} className="w-full text-sm" />
        {imageUrl && (
          <img src={imageUrl} className="h-32 mx-auto object-cover rounded" />
        )}
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="名稱"
          className="w-full p-2 border rounded"
        />
        <div className="flex gap-2 pt-2">
          <button onClick={onCancel} className="flex-1 py-2">
            取消
          </button>
          <button
            onClick={() => onUpload({ name, category, image: imageUrl })}
            disabled={loading || !name}
            className="flex-1 py-2 bg-indigo-600 text-white rounded"
          >
            上架
          </button>
        </div>
      </div>
    </div>
  );
}
