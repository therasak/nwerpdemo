import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";
import Constants from "@constants/api";
import type { RootState } from "@store/index";

export const fetchPendingCounts = createAsyncThunk(
    "pending/fetch",
    async (_, { getState, rejectWithValue }) => {
        try {
            const state = getState() as RootState;
            const token = state.auth.token;

            const res = await axios.get(Constants.GET_PENDING_COUNTS, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            return res.data.data;
        } catch (err: any) {
            console.log("API ERROR:", err.response || err.message);
            return rejectWithValue(err.response?.data || err.message);
        }
    }
);

const pendingSlice = createSlice({
    name: "pending",
    initialState: {
        data: {
            mrinApprovalPending: 0,
            mrinProductionPending: 0,
            storePending: 0,
            acceptToolsPending: 0,
            pgrnPending: 0,
            grnPending: 0,
            orderConvertPending: 0,
            purchaseOrderPending: 0,
            customerPaymentPending: 0,
            supplierPaymentPending: 0,
            iirApprovalPending: 0,
            routeCardPending: 0,
            iirPending: 0,
        },
        loading: false,
    },
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchPendingCounts.pending, (state) => {
                state.loading = true;
            })
            .addCase(fetchPendingCounts.fulfilled, (state, action) => {
                state.loading = false;
                state.data = action.payload;
            })
            .addCase(fetchPendingCounts.rejected, (state) => {
                state.loading = false;
            });
    },
});

export default pendingSlice.reducer;