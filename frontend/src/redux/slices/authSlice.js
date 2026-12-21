// frontend/src/redux/slices/authSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import API from "../../services/api";

const AUTH_STORAGE_KEYS = [
  'token',
  'refreshToken',
  'meId',
  'socialverse_draft_post',
  'sv_device_token',
];

const clearAuthStorage = () => {
  AUTH_STORAGE_KEYS.forEach((key) => {
    try { localStorage.removeItem(key); } catch (_) {}
    try { sessionStorage.removeItem(key); } catch (_) {}
  });
};

// --- THUNKS ---

export const loginUser = createAsyncThunk(
  "auth/loginUser",
  async (credentials, thunkAPI) => {
    try {
      const res = await API.post("/auth/login", credentials);
      
      // Handle both Unified ({ success: true, data: {...} }) and Legacy formats
      const payload = res.data.data || res.data;
      
      const { token, user } = payload;
      
      // Store short-lived access token only; long-lived refresh token lives in HttpOnly cookie
      if (token) localStorage.setItem("token", token);
      localStorage.removeItem("refreshToken");
      if (user && user._id) localStorage.setItem("meId", user._id);
      
      return user;
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || "Login failed";
      return thunkAPI.rejectWithValue(msg);
    }
  }
);

export const fetchMe = createAsyncThunk("auth/fetchMe", async (_, thunkAPI) => {
  try {
    const token = localStorage.getItem('token');
    // Don't even try if no token exists
    if (!token) return null;

    const res = await API.get("/users/me");
    const user = res.data.data || res.data;
    if (user?._id) {
      localStorage.setItem("meId", user._id);
    }
    return user;
  } catch (err) {
    // Only clear local session if the token is explicitly rejected by the server
    if (err?.response?.status === 401) {
      clearAuthStorage(); // Preserves user theme and UI preferences
    }
    return thunkAPI.rejectWithValue(err?.response?.status || 'Network Error'); 
  }
});

// Used for optimistic UI updates (e.g. Profile Edit, Wallet Balance update)
export const updateAuthUser = createAsyncThunk(
    "auth/updateUser", 
    async (userData) => {
        return userData; // Passes data directly to the reducer
    }
);

// --- SLICE ---

const hasToken = (() => {
  try {
    return typeof window !== 'undefined' && typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
      ? Boolean(localStorage.getItem('token'))
      : false;
  } catch (_) {
    return false;
  }
})();

const authSlice = createSlice({
  name: "auth",
  initialState: {
    user: null,
    loading: false,
    isLoading: hasToken,
    error: null,
    checkingAuth: hasToken, 
  },
  reducers: {
    logout: (state) => {
      state.user = null;
      state.error = null;
      state.loading = false;
      state.isLoading = false;
      state.checkingAuth = false;
      
      // Full Cleanup: Clear all local and session cache scopes
      clearAuthStorage(); // Preserves user theme and UI preferences
    },
    clearError: (state) => { 
      state.error = null; 
    },
    setUser: (state, action) => { 
      state.user = action.payload; 
      state.checkingAuth = false;
      state.isLoading = false;
      state.loading = false;
      if (action.payload?._id) {
        localStorage.setItem("meId", action.payload._id);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // --- Login User ---
      .addCase(loginUser.pending, (state) => { 
        state.loading = true; 
        state.isLoading = true;
        state.error = null; 
      })
      .addCase(loginUser.fulfilled, (state, action) => { 
        state.loading = false; 
        state.isLoading = false;
        state.user = action.payload; 
        state.checkingAuth = false; 
        state.error = null; 
      })
      .addCase(loginUser.rejected, (state, action) => { 
        state.loading = false; 
        state.isLoading = false;
        state.user = null;
        state.error = action.payload; 
        state.checkingAuth = false; 
      })
      
      // --- Fetch Me (Session Check) ---
      .addCase(fetchMe.pending, (state) => { 
        state.checkingAuth = true; 
        state.isLoading = true;
      })
      .addCase(fetchMe.fulfilled, (state, action) => { 
        state.user = action.payload || null; 
        state.checkingAuth = false; 
        state.isLoading = false;
        state.loading = false;
        state.error = null;
      })
      .addCase(fetchMe.rejected, (state, action) => { 
        state.user = null; 
        state.checkingAuth = false; 
        state.isLoading = false;
        state.loading = false;
        
        if (action.payload === 401) {
          clearAuthStorage();
        }
      })

      // --- Manual Update ---
      .addCase(updateAuthUser.fulfilled, (state, action) => {
        if (state.user) {
          state.user = { ...state.user, ...action.payload };
        }
      });
  }
});

export const { logout, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
