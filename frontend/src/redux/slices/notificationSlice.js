// frontend/src/redux/slices/notificationSlice.js
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import API from '../../services/api';

export const fetchNotifications = createAsyncThunk('notifications/fetch', async (_, thunkAPI) => {
  try {
    const res = await API.get('/notifications');
    return res.data;
  } catch (err) {
    return thunkAPI.rejectWithValue(err.response?.data?.message || 'Failed');
  }
});

export const fetchUnreadCount = createAsyncThunk('notifications/fetchUnreadCount', async (_, thunkAPI) => {
  try {
    const res = await API.get('/notifications/unread-count');
    const count = res.data?.count ?? res.data?.unreadCount ?? res.data?.data?.unreadCount ?? 0;
    return Number(count) || 0;
  } catch (err) {
    return thunkAPI.rejectWithValue(err.response?.data?.message || 'Failed');
  }
});

export const markNotificationsRead = createAsyncThunk('notifications/markRead', async (_, thunkAPI) => {
  try {
    await API.put('/notifications/mark-read');
    return true;
  } catch (err) {
    return thunkAPI.rejectWithValue(err.response?.data?.message || 'Failed');
  }
});

const notificationSlice = createSlice({
  name: 'notifications',
  initialState: { items: [], unreadCount: 0, loading: false, error: null },
  reducers: {
    setUnreadCount: (state, action) => {
      state.unreadCount = Math.max(0, Number(action.payload) || 0);
    },
    incrementUnread: (state) => {
      state.unreadCount += 1;
    },
    decrementUnread: (state) => {
      state.unreadCount = Math.max(0, state.unreadCount - 1);
    },
    clearUnread: (state) => {
      state.unreadCount = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.items = action.payload;
        if (Array.isArray(action.payload)) {
          state.unreadCount = action.payload.filter((n) => !n.isRead).length;
        }
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.error = action.payload;
      })
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload;
      })
      .addCase(markNotificationsRead.fulfilled, (state) => {
        state.unreadCount = 0;
      });
  },
});

export const { setUnreadCount, incrementUnread, decrementUnread, clearUnread } = notificationSlice.actions;
export default notificationSlice.reducer;
