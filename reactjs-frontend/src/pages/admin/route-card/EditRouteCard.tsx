import Constants from "@constants/api";
import type {RootState} from "@store/index";
import axios from "axios";
import React, {useEffect, useRef, useState} from "react";
import {useSelector} from "react-redux";
import {useNavigate, useParams} from "react-router-dom";
import {CirclePlus, CircleX} from "lucide-react"
import {useDebounce} from "@hooks/useDebounce";
import SmartDropdown from "@components/admin/SmartDropdown";
import {toast} from "react-toastify";
import {useLocation} from "react-router-dom";
import {useReactToPrint} from "react-to-print";
import ConfirmationModal from "@components/admin/ConfirmationModal";



// ─────────────────────────────────────────────
// TypeScript Interfaces
// ─────────────────────────────────────────────

interface ProcessStep {
  _id: string;
  step: string;
  stepNumber?: number;
  operation_no?: number;
  operationType?: number;
}

interface RouteCardRow {
  id: string;
  processId: string;
  processName: string;
  productionQty: number | string | undefined;
  acceptedQty: number | string | undefined;
  rejectedQty: number | string | undefined;
  reworkQtyAccepted: number | string | undefined;
  reworkQtyRejected: number | string | undefined;
  totalOkQty: number | string | undefined;
  employeeName: string;
  date: string;
  inspectorName: string;
  inspectorId: string;
  inspectorDate: string;
  reasonForRejection: string;
  employeeId: string;
  remark: string;
  isNew?: boolean;
  operation_no?: number;
  operationType?: number;
  isTotalRow?: boolean; // ← NEW: marks injected total summary rows
}

interface RouteCardFormData {
  basicDetails: {
    date: string;
    customerCode?: string;
    customerPO?: string;
    customerPOQty?: number | string;
    issuedBy?: string;
    expectedDeliveryDate: string;
  };
  rows: RouteCardRow[];
}

interface Staff {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

interface RouteCardResponse {
  MRINData: {
    finalGood: {
      code: string;
      supplier_part_number: string;
      description: string;
    };
    mrinNumber: string;
    shopOrderQty: number;
  };
  workFlowData: {
    process_steps: (ProcessStep & {operationType?: number})[];
  };
  routeCardData?: RouteCardFormData;
}

interface PageFormat {
  _id: string;
  moduleName: string;
  formatNo: string;
  formatDate: string;
  createdAt: string;
  isActive: boolean;
}

interface Role {
  _id: string;
  roleName: string;
}

interface Staff {
  _id: string;
  firstName: string;
  lastName: string;
  roleId: string;
  // Add other fields if needed
}

// ─────────────────────────────────────────────
// Helper: Inject total rows after each operation group
// when sum of acceptedQty >= shopOrderQty
// ─────────────────────────────────────────────

const getRowsWithTotals = (
  rows: RouteCardRow[],
  shopOrderQty: number
): RouteCardRow[] => {
  if (!rows.length) return rows;

  // Sort by operationType first (0 = production, 1 = testing),
  // then by operation_no as a secondary tie-breaker within each type.
  const sorted = [...rows].sort((a, b) => {
    const typeA = a.operationType ?? 0;
    const typeB = b.operationType ?? 0;

    if (typeA !== typeB) return typeA - typeB;

    const opA = a.operation_no ?? 0;
    const opB = b.operation_no ?? 0;
    return opA - opB;
  });

  const result: RouteCardRow[] = [];
  let i = 0;

  // First group compares against Shop Order Qty
  let previousOperationTotalOkQty = shopOrderQty;

  while (i < sorted.length) {
    const currentOpNo = sorted[i].operation_no;
    const currentOpType = sorted[i].operationType ?? 0;
    const group: RouteCardRow[] = [];

    // Collect all contiguous rows for the current operation_no
    // AND the current operationType — this keeps production and
    // testing rows from ever merging into the same group even if
    // they happen to share an operation_no.
    while (
      i < sorted.length &&
      sorted[i].operation_no === currentOpNo &&
      (sorted[i].operationType ?? 0) === currentOpType
    ) {
      group.push(sorted[i]);
      i++;
    }

    result.push(...group);

    const totalProductionQty = group.reduce(
      (sum, row) => sum + (Number(row.productionQty) || 0),
      0
    );
    const totalAcceptedQty = group.reduce(
      (sum, row) => sum + (Number(row.acceptedQty) || 0),
      0
    );
    const totalRejectedQty = group.reduce(
      (sum, row) => sum + (Number(row.rejectedQty) || 0),
      0
    );
    const totalReworkAccepted = group.reduce(
      (sum, row) => sum + (Number(row.reworkQtyAccepted) || 0),
      0
    );
    const totalReworkRejected = group.reduce(
      (sum, row) => sum + (Number(row.reworkQtyRejected) || 0),
      0
    );
    const totalOkQty = group.reduce(
      (sum, row) => sum + (Number(row.totalOkQty) || 0),
      0
    );

    // Target qty: previous group's totalOkQty (or shopOrderQty for the
    // very first group in the whole list).
    const targetQty = previousOperationTotalOkQty;

    if (targetQty > 0 && totalOkQty >= targetQty) {
      result.push({
        id: `total_${currentOpNo ?? "na"}_${currentOpType}_${i}`,
        isTotalRow: true,
        processId: "",
        processName: "TOTAL",
        productionQty: totalProductionQty,
        acceptedQty: totalAcceptedQty,
        rejectedQty: totalRejectedQty,
        reworkQtyAccepted: totalReworkAccepted,
        reworkQtyRejected: totalReworkRejected,
        totalOkQty,
        employeeName: "",
        employeeId: "",
        date: "",
        inspectorName: "",
        inspectorId: "",
        inspectorDate: "",
        reasonForRejection: "",
        remark: "",
        operation_no: currentOpNo,
        operationType: currentOpType,
        isNew: false,
      });
    }

    // This group's totalOkQty becomes the reference for the next group
    previousOperationTotalOkQty = totalOkQty;
  }

  return result;
};

// ─────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────

const EditRoutCard: React.FC = () => {
  const {token} = useSelector((state: RootState) => state.auth);
  const {data: systemSettings} = useSelector(
    (state: RootState) => state.systemSettings
  );
  const {id} = useParams();
  const [routeCardData, setRouteCardData] = useState<RouteCardResponse | null>(null);
  const [formData, setFormData] = useState<RouteCardFormData>({
    basicDetails: {
      date: new Date().toISOString().split('T')[0],
      customerCode: "--",
      customerPO: "--",
      customerPOQty: "",
      issuedBy: "",
      expectedDeliveryDate: "",
    },
    rows: []
  });
  const [staffSearchInput, setStaffSearchInput] = useState<string>('');
  const debouncedStaffSearch = useDebounce(staffSearchInput, 500);
  const [staffsData, setStaffsData] = useState<Staff[]>([]);
  const location = useLocation();
  const isView = location.state?.isView || false;
  const [isEdit, setIsEdit] = useState<boolean>(false);
  const navigate = useNavigate();
  const [pageFormat, setPageFormat] = useState<PageFormat>();
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSaving, _setIsSaving] = useState(false);
  const [roleId, setRoleId] = useState<Role[]>([]);

  // ── Utilities ──────────────────────────────

  const generateRowId = () =>
    `row_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  const initializeRows = (
    processSteps: (ProcessStep & {operationType?: number})[]
  ): RouteCardRow[] =>
    processSteps.map((step) => ({
      id: generateRowId(),
      processId: step._id,
      processName: step.step,
      productionQty: "",
      acceptedQty: "",
      rejectedQty: "",
      reworkQtyAccepted: "",
      reworkQtyRejected: "",
      totalOkQty: "",
      employeeName: "",
      employeeId: "",
      date: "",
      inspectorName: "",
      inspectorId: "",
      operation_no: step.operation_no,
      inspectorDate: "",
      reasonForRejection: "",
      remark: "",
      operationType: step.operationType ?? 0,
    }));

  // ── API calls ──────────────────────────────

  const fetchRouteCardData = async () => {
    try {
      const response = await axios.get(
        `${Constants.GET_MRIN_ROUTE_CARD}/${id}`,
        {headers: {Authorization: `Bearer ${token}`}}
      );

      const data = response?.data?.data;
      // console.log("Fetched route card data:", data);
      setIsEdit(response?.data?.isEdit);
      setRouteCardData(data);
      // console.log("RO", data?.MRINData?.saleOrderId?.billTo?.code)

      if (data?.routeCardData?.rows) {
        setFormData({
          basicDetails: {
            date: data?.MRINData?.createdAt,
            customerCode: data?.MRINData?.saleOrderId?.billTo?.code || "--",
            customerPO: data?.routeCardData?.basicDetails?.customerPO || "--",
            customerPOQty: data?.routeCardData?.basicDetails?.customerPOQty || "",
            issuedBy: data?.routeCardData?.basicDetails?.issuaedBy || "",
            expectedDeliveryDate: data?.routeCardData?.basicDetails?.expectedDeliveryDate || "",
          },
          rows: data.routeCardData.rows.map((row: any) => ({
            ...row,
            id: generateRowId(),
            isNew: false,
          })),
        });
      } else if (data?.workFlowData?.process_steps) {
        setFormData({
          basicDetails: {
            date: data?.MRINData?.createdAt,
            customerCode: data?.MRINData?.saleOrderId?.billTo?.code,
            customerPO: "--",
            customerPOQty: "",
            issuedBy: "",
            expectedDeliveryDate: "",
          },
          rows: initializeRows(data.workFlowData.process_steps),
        });
      }
    } catch (err) {
      console.error("Error fetching route card data:", err);
      toast.error("Failed to fetch route card data");
    }
  };


  const fetchStaffData = async () => {
    try {
      const response = await axios.get(Constants.GET_STAFF_ROUTE_CARD, {
        params: {search: debouncedStaffSearch, limit: 100, page: 1},
        headers: {Authorization: `Bearer ${token}`},
      });
      setStaffsData(response.data.data.staffs);
    } catch (err) {
      console.error(err);
    }
  };

  // const staffDropdownItems = staffsData.map((staff) => ({
  //   id: staff.id,
  //   name: `${staff.firstName} ${staff.lastName}`,
  // }));



  // const emplyoeeDropdown
  const fetchPageFormat = async () => {
    try {
      const res = await axios.get(
        `${Constants.GET_FORMAT_BY_MODULE_URL}/ROUTE CARD`,
        {headers: {Authorization: `Bearer ${token}`}},
      );
      setPageFormat(res.data.data);
    } catch {
      console.error("Failed to fetch page format for ROUTE CARD module");
    }
  };

  // get The role for filter the users
  useEffect(() => {
    const getUsersRol = async () => {
      try {
        const response = await axios.get(`${Constants.GET_USER_ROLE}`,
          {headers: {Authorization: `Bearer ${token}`}},
        )
        setRoleId(response?.data?.data)
        // console.log(response)
      }
      catch (err) {
        console.log("Error", err)
      }
    }
    getUsersRol();
  }, [])

  // ── Effects ────────────────────────────────

  useEffect(() => {fetchStaffData();}, [debouncedStaffSearch]);

  useEffect(() => {
    if (token) {
      fetchRouteCardData();
      fetchStaffData();
      fetchPageFormat();
    }
  }, [token]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // ── Handlers ───────────────────────────────

  const handleBasicDetailChange = (
    field: keyof RouteCardFormData['basicDetails'],
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      basicDetails: {...prev.basicDetails, [field]: value},
    }));
  };

  const handleRowChange = (
    rowId: string,
    field: keyof RouteCardRow,
    value: number | string
  ) => {
    setFormData((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => {
        if (row.id !== rowId) return row;
        if (row.operationType === 1) return row; // testing flow — no edits

        const updatedRow = {...row, [field]: value};

        if (field === 'acceptedQty' || field === 'reworkQtyAccepted') {
          const accepted = Number(updatedRow.acceptedQty) || 0;
          const reworkAccepted = Number(updatedRow.reworkQtyAccepted) || 0;
          updatedRow.totalOkQty = accepted + reworkAccepted;
        }

        if (field === 'rejectedQty') {
          const shopOrderQty = Number(routeCardData?.MRINData?.shopOrderQty) || 0;
          if (Number(value) > shopOrderQty) updatedRow.rejectedQty = shopOrderQty;
          const productionQty = Number(updatedRow.productionQty) || 0;
          const rejectedQty = Number(updatedRow.rejectedQty) || 0;
          updatedRow.acceptedQty = productionQty - rejectedQty || 0;
          updatedRow.totalOkQty =
            (Number(updatedRow.acceptedQty) || 0) +
            (Number(updatedRow.reworkQtyAccepted) || 0);
        }

        // ─── REPLACE the old productionQty block with this ───
        if (field === 'productionQty') {
          const maxProductionQty = getMaxProductionQty(
            updatedRow,
            prev.rows,
            Number(routeCardData?.MRINData?.shopOrderQty) || 0
          );

          if (Number(value) > maxProductionQty) {
            updatedRow.productionQty = maxProductionQty;
            toast.warning(
              `Production qty cannot exceed previous step's accepted qty (${maxProductionQty})`
            );
          }
        }
        // ────────────────────────────────────────────────────

        return updatedRow;
      }),
    }));
  };
  const handleAddRow = (beforeRowId: string, _operation_no: number | undefined) => {
    const targetRow = formData.rows.find((row) => row.id === beforeRowId);

    if (!targetRow) return;

    if (targetRow.operationType === 1) {
      toast.warning("Cannot add rows after testing flow");
      return;
    }

    // Duplicate the selected row
    const newRow: RouteCardRow = {
      ...targetRow,
      // Generate a new id
      id: generateRowId(),
      // Mark as newly added
      isNew: true,
      // Reset only the editable values
      productionQty: "",
      acceptedQty: "",
      rejectedQty: "",
      reworkQtyAccepted: "",
      reworkQtyRejected: "",
      totalOkQty: "",

      employeeId: "",
      employeeName: "",
      date: "",
      inspectorId: "",
      inspectorName: "",
      inspectorDate: "",
      reasonForRejection: "",
      remark: "",
    };
    setFormData((prev) => {
      const rowIndex = prev.rows.findIndex((row) => row.id === beforeRowId);

      const newRows = [...prev.rows];
      newRows.splice(rowIndex + 1, 0, newRow);

      return {
        ...prev,
        rows: newRows,
      };
    });
  };

  const handleDeleteRow = (rowId: string) => {
    // const targetRow = formData.rows.find((row) => row.id === rowId);
    // if (targetRow?.operationType === 1) {
    //   toast.warning("Cannot delete testing flow rows");
    //   return;
    // }
    setFormData((prev) => ({
      ...prev,
      rows: prev.rows.filter((row) => row.id !== rowId),
    }));
  };

  const qualityControlRole = roleId.find(
    (role) => role.roleName === "Quality Control"
  );

  const operatorRole = roleId.find(
    (role) => role.roleName === "Operator"
  );

  const qualityControlUsers = staffsData.filter(
    (staff: Staff) => staff.roleId === qualityControlRole?._id
  );

  const operatorUsers = staffsData.filter(
    (staff: Staff) => staff.roleId === operatorRole?._id
  );

  const qualityControlDropdownItems = qualityControlUsers.map((staff) => ({
    id: staff.id,
    name: `${staff.firstName} ${staff.lastName}`.trim(),
  }));


  const operatorDropdownItems = operatorUsers.map((staff) => ({
    id: staff.id,
    name: `${staff.firstName} ${staff.lastName}`.trim(),
  }));

  // ─────────────────────────────────────────────
  // Helper: Get max allowed productionQty for a row
  // = totalAcceptedQty of the previous operation_no group
  // (first step still falls back to shopOrderQty)
  // ─────────────────────────────────────────────

  const getMaxProductionQty = (
    currentRow: RouteCardRow,
    allRows: RouteCardRow[],
    shopOrderQty: number
  ): number => {
    const currentOpNo = currentRow.operation_no;
    const currentOpType = currentRow.operationType ?? 0;
    if (currentOpNo === undefined) return shopOrderQty;

    // Build the SAME ordered list of (operationType, operation_no) groups
    // that getRowsWithTotals uses for display — operationType first,
    // operation_no as tie-breaker. Using a composite key avoids collapsing
    // a production and testing row that happen to share an operation_no.
    const groupKeys = Array.from(
      new Set(
        allRows
          .filter((r) => r.operation_no !== undefined)
          .map((r) => `${r.operationType ?? 0}_${r.operation_no}`)
      )
    ).sort((a, b) => {
      const [typeA, opA] = a.split('_').map(Number);
      const [typeB, opB] = b.split('_').map(Number);
      if (typeA !== typeB) return typeA - typeB;
      return opA - opB;
    });

    const currentKey = `${currentOpType}_${currentOpNo}`;
    const idx = groupKeys.indexOf(currentKey);

    // First group overall — fall back to shopOrderQty
    if (idx <= 0) return shopOrderQty;

    const prevKey = groupKeys[idx - 1];
    const [prevType, prevOpNo] = prevKey.split('_').map(Number);

    const prevGroupRows = allRows.filter(
      (r) => r.operation_no === prevOpNo && (r.operationType ?? 0) === prevType
    );

    const prevTotalOkQty = prevGroupRows.reduce(
      (sum, r) => sum + (Number(r.totalOkQty) || 0),
      0
    );

    return prevTotalOkQty;
  };

  const handleSave = async () => {
    try {
      const nonEmptyRows = formData.rows.filter((row) => {
        // Always keep original workflow rows (have a processId from backend).
        // This preserves operation_no anchors even if no data has been filled yet,
        // preventing total rows from drifting to the end on reload.
        if (row.processId && row.processId.trim() !== '' && !row.isNew) return true;

        // For user-added rows (isNew), only keep if they have at least some data
        const hasAnyValue =
          row.processName?.trim() !== '' ||
          row.productionQty?.toString().trim() !== '' ||
          row.acceptedQty?.toString().trim() !== '' ||
          row.rejectedQty?.toString().trim() !== '' ||
          row.reworkQtyAccepted?.toString().trim() !== '' ||
          row.reworkQtyRejected?.toString().trim() !== '' ||
          row.totalOkQty?.toString().trim() !== '' ||
          row.employeeName?.trim() !== '' ||
          row.employeeId?.trim() !== '' ||
          row.date?.trim() !== '' ||
          row.inspectorName?.trim() !== '' ||
          row.inspectorId?.trim() !== '' ||
          row.inspectorDate?.trim() !== '' ||
          row.reasonForRejection?.trim() !== '' ||
          row.remark?.trim() !== '';
        return hasAnyValue;
      });

      /// For the status tracking code
      const productionRows = formData.rows.filter(
        row => (row.operationType ?? 0) === 0
      );

      const operationCount = new Set(
        productionRows
          .filter(row => row.operation_no !== undefined)
          .map(row => row.operation_no)
      ).size;

      const completedCount = getRowsWithTotals(
        productionRows,
        Number(routeCardData?.MRINData?.shopOrderQty) || 0
      ).filter(row => row.isTotalRow).length;

      const routeCardStatus =
        completedCount === operationCount
          ? "completed"
          : "pending";

      // end the status

      if (nonEmptyRows.length === 0) {
        alert("No data to save. Please add at least one row with data.");
        return;
      }

      const payload = {
        mrinId: id,
        ProductionStatus: routeCardStatus,
        routeCardData: {
          rows: nonEmptyRows.map((row) => {
            const {id: _id, isNew, isTotalRow, ...rest} = row; // strip frontend-only fields
            return {
              ...rest,
              productionQty: rest.productionQty ? Number(rest.productionQty) : undefined,
              acceptedQty: rest.acceptedQty ? Number(rest.acceptedQty) : undefined,
              rejectedQty: rest.rejectedQty ? Number(rest.rejectedQty) : undefined,
              reworkQtyAccepted: rest.reworkQtyAccepted ? Number(rest.reworkQtyAccepted) : undefined,
              reworkQtyRejected: rest.reworkQtyRejected ? Number(rest.reworkQtyRejected) : undefined,
              totalOkQty: rest.totalOkQty ? Number(rest.totalOkQty) : undefined,
            };
          }),
        },
      };

      const response = await axios.post(
        `${Constants.SAVE_ROUTE_CARD}`,
        payload,
        {headers: {Authorization: `Bearer ${token}`}}
      );

      if (response.data.success) {
        toast.success("Route card saved");
        navigate('/admin/route-card');
        setFormData((prev) => ({...prev, rows: nonEmptyRows}));
        await fetchRouteCardData();
      }
    } catch (error: any) {
      toast.error("Error saving route card");
      const errorMessage = error.response?.data?.message || "Failed to save route card";
      alert(errorMessage);
    }
  };

  // ── Print ──────────────────────────────────

  const componentRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: "Route Card",
    pageStyle: `
    @page {
      size: auto;
      margin: 2mm 2mm;
    }
    @page:first { margin: 2mm 2mm; }
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    thead { display: table-header-group; }
    tbody { display: table-row-group; }
    tr { page-break-inside: avoid; }
    .no-print { display: none !important; }
  `,
  });

  // ── Derived render data ────────────────────

  // shopOrderQty used for total-row injection
  const shopOrderQty = Number(routeCardData?.MRINData?.shopOrderQty) || 0;

  // rowsWithTotals: original rows + injected total rows (read-only, not saved)
  const rowsWithTotals = getRowsWithTotals(formData.rows, shopOrderQty);

  // S.No counter — skips total rows and new rows
  let processIndex = 0;

  const isRowDisabled = (row: RouteCardRow) =>
    row.operationType === 1 || !!row.isTotalRow;

  // ----------------------------------------Date wise Lock ----------------

  const formatDate = (date:any) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const twoDaysBefore = new Date(today);
  twoDaysBefore.setDate(today.getDate() - 2);

  const mrinDate = new Date(formData.basicDetails.date);
  mrinDate.setHours(0, 0, 0, 0);

  const minAllowedDate =
    mrinDate > twoDaysBefore ? mrinDate : twoDaysBefore;

  const minDate = formatDate(minAllowedDate);
  const maxDate = formatDate(today);

  // ── Render ─────────────────────────────────
  return (
    <div className="w-full overflow-x-auto p-4">

      {/* ── Inject print styles ── */}
      <style>{`
@media print {

  @page {
    size: auto;
    margin: 2mm;
  }

  body {
    margin: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .no-print {
    display: none !important;
  }

  .print-container {
    width: 100% !important;
    max-width: none !important;
  }

  table {
    width: 100% !important;
    border-collapse: collapse;
  }

  /* IMPORTANT: Repeat headers on every page */
  thead {
    display: table-header-group;
  }

  tfoot {
    display: table-footer-group;
  }

  tbody {
    display: table-row-group;
  }

  tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }

}
`}</style>

      <div className="print-container min-w-350" ref={componentRef}>

        <table className="w-full border-collapse border border-black text-xs">
          <colgroup>
            <col style={{width: '4%'}} />
            <col style={{width: '3%'}} />
            <col style={{width: '13%'}} />
            <col style={{width: '6%'}} />
            <col style={{width: '6%'}} />
            <col style={{width: '6%'}} />
            <col style={{width: '5%'}} />
            <col style={{width: '5%'}} />
            <col style={{width: '6%'}} />
            <col style={{width: '10%'}} />
            <col style={{width: '7%'}} />
            <col style={{width: '10%'}} />
            <col style={{width: '7%'}} />
            <col style={{width: '7%'}} />
            <col style={{width: '5%'}} />
          </colgroup>

          {/* ════════════════════════════════════════
        THEAD — repeats on every printed page
    ════════════════════════════════════════ */}
          <thead>

            {/* ── Logo / Title ── */}
            <tr>
              <td colSpan={15} className="p-0 border border-black">
                <table className="w-full border-collapse text-xs">
                  <tbody>
                    <tr>
                      <td className="border-r border-black p-2 w-[15%]">
                        <img
                          src={systemSettings?.company?.siteLogo}
                          alt="company logo"
                          className="h-10 object-contain"
                        />
                      </td>
                      <td className="text-center font-bold text-base tracking-widest py-3">
                        ROUTE CARD
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>

            {/* ── Basic Details ── */}
            <tr>
              <td colSpan={15} className="p-0 border border-black border-t-0">
                <table className="w-full border-collapse text-xs">
                  <tbody>
                    <tr>
                      <td className="border border-black p-1 font-semibold bg-gray-50 w-[12%]">PART NUMBER</td>
                      <td className="border border-black p-1 w-[21%]">
                        {routeCardData?.MRINData?.finalGood?.code} / {routeCardData?.MRINData?.finalGood?.supplier_part_number}
                      </td>
                      <td className="border border-black p-1 font-semibold bg-gray-50 w-[12%]">DATE</td>
                      <td className="border border-black p-0 w-[21%]">
                        <input
                          type="date"
                          className="w-full p-1 outline-none text-xs bg-transparent"
                          value={
                            formData.basicDetails.date
                              ? new Date(formData.basicDetails.date).toISOString().split("T")[0]
                              : ""
                          }
                          onChange={(e) =>
                            handleBasicDetailChange("date", e.target.value)
                          }
                          readOnly
                        />
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 font-semibold bg-gray-50">PART DESCRIPTION</td>
                      <td className="border border-black p-1">{routeCardData?.MRINData?.finalGood?.description}</td>
                      <td className="border border-black p-1 font-semibold bg-gray-50">CUSTOMER CODE</td>
                      <td className="border border-black p-0">
                        <input className="w-full p-1 outline-none text-xs bg-transparent"
                          value={formData.basicDetails.customerCode || ''}
                          readOnly
                          onChange={(e) => handleBasicDetailChange('customerCode', e.target.value)} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 font-semibold bg-gray-50">SHOP ORDER NO</td>
                      <td className="border border-black p-1">{routeCardData?.MRINData?.mrinNumber}</td>
                      <td className="border border-black p-1 font-semibold bg-gray-50">CUSTOMER PO NO</td>
                      <td className="border border-black p-0">
                        <input className="w-full p-1 outline-none text-xs bg-transparent"
                          value={formData.basicDetails.customerPO}
                          onChange={(e) => handleBasicDetailChange('customerPO', e.target.value)} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 font-semibold bg-gray-50">SHOP ORDER QTY</td>
                      <td className="border border-black p-1">{routeCardData?.MRINData?.shopOrderQty}</td>
                      <td className="border border-black p-1 font-semibold bg-gray-50">CUSTOMER PO QTY</td>
                      <td className="border border-black p-0">
                        <input className="w-full p-1 outline-none text-xs bg-transparent"
                          value={formData.basicDetails.customerPOQty}
                          onChange={(e) => handleBasicDetailChange('customerPOQty', e.target.value)} />
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black p-1 font-semibold bg-gray-50 w-[12%]">ISSUED BY</td>
                      <td className="border border-black p-0 w-[22%]">
                        <input className="w-full p-1 outline-none text-xs bg-transparent"
                          value={formData.basicDetails.issuedBy}
                          onChange={(e) => handleBasicDetailChange('issuedBy', e.target.value)} />
                      </td>
                      <td className="border border-black p-1 font-semibold bg-gray-50">EXP. DELIVERY DATE</td>
                      <td className="border border-black p-0">
                        <input type="date" className="w-full p-1 outline-none text-xs bg-transparent"
                          value={formData.basicDetails.expectedDeliveryDate}
                          onChange={(e) => handleBasicDetailChange('expectedDeliveryDate', e.target.value)} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>

            {/* ── Column Headers row 1 ── */}
            <tr className="bg-gray-100">
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>S.No</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Po.No</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Process Name</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Production<br />Qty</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Accepted<br />Qty</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Rejected<br />Qty</th>
              <th className="border border-black p-1 text-center font-semibold" colSpan={2}>Rework Quantity</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Total<br />OK Qty</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Employee</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Date</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Inspector</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Date</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Reason for<br />Rejection</th>
              <th className="border border-black p-1 text-center font-semibold" rowSpan={2}>Remarks</th>
            </tr>
            {/* ── Column Headers row 2 ── */}
            <tr className="bg-gray-100">
              <th className="border border-black p-1 text-center font-semibold">Accepted</th>
              <th className="border border-black p-1 text-center font-semibold">Rejected</th>
            </tr>

          </thead>

          {/* ════════════════════════════════════════
        TBODY — data rows (unchanged)
    ════════════════════════════════════════ */}
          <tbody>
            {rowsWithTotals.map((row) => {
              if (!row.isNew && !row.isTotalRow) processIndex++;

              const isTotalRow = !!row.isTotalRow;
              const disabled = isRowDisabled(row) || isView;

              return (
                <tr
                  key={row.id}
                  className={
                    isTotalRow
                      ? 'bg-amber-50 font-bold'
                      : disabled
                        ? 'bg-gray-50'
                        : 'hover:bg-blue-50/30'
                  }
                >
                  {/* S.No */}
                  <td className="border border-black p-0">
                    <div className="flex items-center justify-center gap-1 px-1 py-1 min-h-7">
                      {isTotalRow ? (
                        <span className="text-[10px] text-amber-700 font-bold">COMPLETED</span>
                      ) : (
                        <>
                          <span className="text-[11px]">{!row.isNew ? processIndex : ""}</span>
                          {!isView && !disabled && (
                            <div className="flex gap-1">
                              <button onClick={() => handleAddRow(row.id, row.operation_no)}
                                className="text-green-600 hover:text-green-800" title="Add row">
                                <CirclePlus size={13} />
                              </button>
                              <button onClick={() => handleDeleteRow(row.id)}
                                className="text-red-500 hover:text-red-700" title="Delete row">
                                <CircleX size={13} />
                              </button>
                            </div>
                          )}
                          {disabled && row.operationType === 1 && (
                            <span className="text-[9px] text-blue-600 font-semibold">TEST</span>
                          )}
                        </>
                      )}
                    </div>
                  </td>

                  <td className="border border-black p-0 text-center">
                    <span className="text-[11px]">
                      {row.operation_no}
                    </span>
                  </td>

                  {/* Process Name */}
                  <td className="border border-black p-0">
                    {isTotalRow ? (
                      <div className="p-1 text-center text-amber-800 text-[11px] font-bold">── COMPLETED ──</div>
                    ) : row.isNew ? (
                      <input value={row.processName}
                        onChange={(e) => handleRowChange(row.id, 'processName', e.target.value)}
                        placeholder="Process name..."
                        className="w-full p-1 outline-none text-center text-xs bg-transparent"
                        disabled={disabled} />
                    ) : (
                      <div className={`p-1 text-center text-[11px] ${disabled ? 'text-gray-600' : ''}`}>
                        {row.processName}
                      </div>
                    )}
                  </td>

                  {/* Production Qty */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.productionQty}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'productionQty', e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      type="number" readOnly={isTotalRow || disabled} disabled={disabled} />
                  </td>

                  {/* Accepted Qty */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.acceptedQty}
                      type="number" readOnly disabled={disabled} />
                  </td>

                  {/* Rejected Qty */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.rejectedQty}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'rejectedQty', e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      type="number" readOnly={isTotalRow} disabled={disabled} />
                  </td>

                  {/* Rework Accepted */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.reworkQtyAccepted}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'reworkQtyAccepted', e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      type="number" readOnly={isTotalRow} disabled={disabled} />
                  </td>

                  {/* Rework Rejected */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.reworkQtyRejected}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'reworkQtyRejected', e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      type="number" readOnly={isTotalRow} disabled={disabled} />
                  </td>

                  {/* Total OK Qty */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50 font-bold' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.totalOkQty}
                      type="number" readOnly disabled={disabled} />
                  </td>

                  {/* Employee */}
                  <td className="border border-black p-0">
                    {!isView && !disabled && !isTotalRow ? (
                      <SmartDropdown
                        items={operatorDropdownItems}
                        value={row.employeeName}
                        onFocus={() => setStaffSearchInput("")}
                        onChange={(value) => {
                          setStaffSearchInput(value);
                          if (value === '') {
                            handleRowChange(row.id, "employeeId", "");
                            handleRowChange(row.id, "employeeName", "");
                          }
                        }}
                        onSelect={(selectedItem) => {
                          if (selectedItem) {
                            handleRowChange(row.id, "employeeId", selectedItem.id);
                            handleRowChange(row.id, "employeeName", selectedItem?.name || '');
                            setStaffSearchInput('');
                          }
                        }}
                        selectedItem={row.employeeId ? {id: row.employeeId, name: row.employeeName} : null}
                        placeholder="Search staff..."
                      />
                    ) : (
                      <div className={`p-1 text-center text-[11px] ${isTotalRow ? 'bg-amber-50' : ''}`}>
                        {row.employeeName}
                      </div>
                    )}
                  </td>

                  {/* Date */}
                  {isTotalRow ? <></> :
                    <td className="border border-black p-0">
                      <input type="date"
                        className={`w-full p-1 outline-none text-center text-[10px] uppercase
                      ${isTotalRow ? 'bg-amber-50' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                        value={row.date}
                        min={minDate}
                        max={maxDate}
                        onChange={(e) => !isTotalRow && handleRowChange(row.id, 'date', e.target.value)}
                        disabled={disabled} />
                    </td>}

                  {/* Inspector */}
                  <td className="border border-black p-0">
                    {!isView && !disabled && !isTotalRow ? (
                      <SmartDropdown
                        items={qualityControlDropdownItems}
                        placeholder="Inspector..."
                        value={row.inspectorName}
                        onFocus={() => setStaffSearchInput("")}
                        onChange={(value) => {
                          setStaffSearchInput(value);
                          if (value === '') {
                            handleRowChange(row.id, "inspectorId", "");
                            handleRowChange(row.id, "inspectorName", "");
                          }
                        }}
                        onSelect={(selectedItem) => {
                          if (selectedItem) {
                            handleRowChange(row.id, "inspectorId", selectedItem.id);
                            handleRowChange(row.id, "inspectorName", selectedItem?.name || '');
                            setStaffSearchInput('');
                          } else {
                            handleRowChange(row.id, "inspectorId", "");
                            handleRowChange(row.id, "inspectorName", "");
                          }
                        }}
                        selectedItem={row.inspectorId ? {id: row.inspectorId, name: row.inspectorName} : null}
                      />
                    ) : (
                      <div className={`p-1 text-center text-[11px] ${isTotalRow ? 'bg-amber-50' : ''}`}>
                        {row.inspectorName}
                      </div>
                    )}
                  </td>

                  {/* Inspector Date */}
                  {isTotalRow ? <></> :
                    <td className="border border-black p-0">
                      <input type="date"
                        className={`w-full p-1 outline-none text-center text-[10px] uppercase
                      ${isTotalRow ? 'bg-amber-50' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                        value={row.inspectorDate}
                        min={minDate}
                        max={maxDate}
                        onChange={(e) => !isTotalRow && handleRowChange(row.id, 'inspectorDate', e.target.value)}
                        disabled={disabled} />
                    </td>}

                  {/* Reason for Rejection */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.reasonForRejection}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'reasonForRejection', e.target.value)}
                      disabled={disabled} readOnly={isTotalRow} />
                  </td>

                  {/* Remark */}
                  <td className="border border-black p-0">
                    <input className={`w-full p-1 outline-none text-center text-xs
                    ${isTotalRow ? 'bg-amber-50' : disabled ? 'bg-transparent' : 'bg-transparent'}`}
                      value={row.remark}
                      onChange={(e) => !isTotalRow && handleRowChange(row.id, 'remark', e.target.value)}
                      disabled={disabled} readOnly={isTotalRow} />
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr>
              <th className="text-[10px] text-left pl-2 py-0.5" colSpan={15}>
                FORMAT NUMBER: {pageFormat?.formatNo} dt:{" "}
                {pageFormat?.formatDate
                  ? new Date(pageFormat.formatDate).toLocaleDateString("en-GB")
                  : ""}
              </th>
            </tr>
          </tfoot>

        </table>
      </div>

      {/* ── SAVE BUTTON ── */}
      {!isView && (
        <div className="no-print mb-4 flex justify-end">
          <button onClick={() => setShowConfirmModal(true)}
            className="bg-blue-600 mt-4 text-white px-6 py-2 rounded hover:bg-blue-700">
            {isEdit ? "Update Route Card" : "Save Route Card"}
          </button>
        </div>
      )}

      {/* ── PRINT BUTTON ── */}
      {isView && (
        <div className="no-print mb-4 flex justify-end">
          <button onClick={handlePrint}
            className="bg-blue-600 mt-4 text-white px-6 py-2 rounded hover:bg-blue-700">
            Save / Print
          </button>
        </div>
      )}
      <ConfirmationModal
        isOpen={showConfirmModal}
        title="Confirm Action"
        message={
          "Are you sure to save "
        }
        confirmText={
          "Save route card"
        }
        cancelText="Cancel"
        onConfirm={handleSave}
        onCancel={() => setShowConfirmModal(false)}
        isLoading={isSaving}
      />
    </div>
  );
};

export default EditRoutCard;