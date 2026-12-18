import React, { useEffect, useState, Fragment } from "react";
import DateInput from "@components/admin/DateInput";
import axios from "axios";
import Constants from "@constants/api";
import { useSelector } from "react-redux";
import type { RootState } from "@store/index";
import { useDebounce } from "@hooks/useDebounce";
import { toast } from "react-toastify";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import SupplierCard from "@components/admin/SupplierCard";
import AdminCard from "@components/admin/AdminCard";
import FullPageLoader from "@components/admin/FullPageLoader";
import SubmitButton from "@components/admin/SubmitButton";
import type {
  OptionType,
  SelectedAdmin,
  SelectedSupplier,
} from "@models/common";
import type {
  ProductItem
} from "@models/product";
import AsyncSelect from "react-select/async";
import UserSelect, { type UserOption } from '@components/admin/UserSelect';
import ConfirmationModal from "@components/admin/ConfirmationModal";

interface PurchaseFormData {
  grnId: string;
  iirId: string;
  purchaseId: string;
  purchaseOrderId: string;
  userId: string;
  billFrom: string;
  billTo: string;
  purchaseDate: Date | null;
  iirNumber: number;
  iirDate: Date | null;
  status: string;
  billOfEntry: string;
  invoiceNumber: string;
  grnNumber: string;
  grnDate: Date | null;
  variableSample: number;
  attributeSample: number;
  shippingTo: string;
  receiverName: string;
  receiverPhone: string;
  items: ProductItem[];
  testReportReceived: "yes" | "no" | null;
  isRohsApplication: "yes" | "no" | null;
  subAssembliesChecked: "yes" | "no" | null;
  subAssembliesAvlb: number | null;
  lotStatus: "accepted" | "rejected" | "deviation" | null;
  acceptedQty: number | null;
  rejectedQty: number | null;
  iirRemarks: string | null;
  note: string | null;
  dimensionalCheckData: DimensionalCheckData[];
  instNo: string;
  createdById: string;
}

interface DimensionalSample {
  sampleNumber: number;
  cavity: string;
  measurements: {
    [parameterId: string]: string;
  };
  // instruments: {
  //   [parameterId: string]: {
  //     instrumentId: string | null;
  //     instrumentName: string | null;
  //   };
  // };
  status: "pass" | "fail" | null;
}

interface DimensionalParameter {
  id: string;
  inspection_parameter: string;
  specific_value: string;
  value_type: string;
  tolerence_level: string;
  unit: string;
}

interface DimensionalCheckData {
  productId: string;
  parameters: DimensionalParameter[];
  samples: DimensionalSample[];
}

interface SampleMaster {
  _id: string;
  minRange: number;
  maxRange: number;
  variableSample: number;
  attributeSample: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface InstrumentOption {
  value: string;
  label: string;
  instrumentName: string;
}

interface breakDownData {
  id: string;
  productId: string;
  note: string;
  qty: number;
  traceability: string;
}

const EditIir: React.FC = () => {
  const navigate = useNavigate();

  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const purchaseId = id || "";
  const itemId = searchParams.get("itemId") || "";

  const { token, user } = useSelector((state: RootState) => state.auth);
  const isAdmin = user?.user_type === 1;
  const { data: systemSettings } = useSelector(
    (state: RootState) => state.systemSettings,
  );
  const [_adminUsers, setAdminUsers] = useState<OptionType[]>([]);
  const [_suppliers, setSuppliers] = useState<OptionType[]>([]);
  const [supplierSearchInput, _setSupplierSearchInput] = useState<string>("");
  const debouncedSupplierSearchTerm = useDebounce(supplierSearchInput, 500);
  const [selectedAdmin, setSelectedAdmin] = useState<OptionType | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<OptionType | null>(null,);
  const [companyDetails, setCompanyDetails] = useState<SelectedAdmin | null>(null,);
  const [supplierDetails, setSupplierDetails] = useState<SelectedSupplier | null>(null);
  const [purchaseFormData, setPurchaseFormData] = useState<PurchaseFormData>({
    grnId: "",
    iirId: "",
    userId: user?.id || "",
    purchaseId: "",
    purchaseOrderId: "",
    billFrom: "",
    billTo: "",
    purchaseDate: null,
    iirNumber: 0,
    iirDate: new Date(),
    status: "",
    billOfEntry: "",
    invoiceNumber: "",
    grnNumber: "",
    grnDate: new Date(),
    variableSample: 0,
    attributeSample: 0,
    shippingTo: "",
    receiverName: "",
    receiverPhone: "",
    items: [],
    testReportReceived: null,
    isRohsApplication: null,
    subAssembliesChecked: null,
    subAssembliesAvlb: 0,
    lotStatus: null,
    acceptedQty: 0,
    rejectedQty: 0,
    iirRemarks: "",
    note: "If any material is approved under deviation get the approval from MR or customer",
    dimensionalCheckData: [],
    instNo: "",
    createdById: user?.id || ""
  });

  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});
  const [isFetching, setIsFetching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  const [generatedListData, setGeneratedListData] = useState<{
    variableSample: number; isGenerated: boolean;
  }>({
    variableSample: 0, isGenerated: false,
  });

  const [visualInspections, setVisualInspections] = useState<
    Record<
      string,
      {
        productId: string;
        parameterId: string;
        observation: "ok" | "no";
        status: "pass" | "fail";
        remark: string;
      }
    >
  >({});

  const [dimensionalSamples, setDimensionalSamples] = useState<DimensionalSample[]>([]);
  const [sampleMasterConfig, setSampleMasterConfig] = useState<SampleMaster | null>(null);
  // const [_selectedInstrument, setSelectedInstrument] = useState<InstrumentOption | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserOption | null>(null);

  const [nextIIR, setNextIIR] = useState("");
  const [sharedInstruments, setSharedInstruments] = useState<{
    [parameterId: string]: { instrumentId: string | null; instrumentName: string | null }
  }>({});

  const symbolMap: any = {
    "+": "+",
    "-": "-",
    "+-": "±",
    "nominal": "N",
  };

  const [_isbreakDownModalOpen, setIsBreakDownModalOpen] = useState<boolean>(false);

  const [breakDownData, setBreakDownData] = useState<breakDownData[]>([]);
  console.log("Breakdown Data:", breakDownData);
  // Fetch sample masters
  const fetchSampleMasterForQuantity = async (quantity: number) => {
    try {
      const response = await axios.get(Constants.GET_ACTIVE_SAMPLE_MASTER_URL, {
        params: { quantity },
        headers: { Authorization: `Bearer ${token}` },
      });
      return response.data.data;
    } catch (error) {
      console.error("Error fetching sample master:", error);
      return null;
    }
  };

  useEffect(() => {
    const applySampleMaster = async () => {
      const invoiceQty = purchaseFormData.items[0]?.qty || 0;
      if (invoiceQty > 0) {
        const config = await fetchSampleMasterForQuantity(invoiceQty);
        if (config) {
          setSampleMasterConfig(config);
          setPurchaseFormData(prev => ({
            ...prev,
            variableSample: config.variableSample,
            attributeSample: config.attributeSample
          }));
          toast.info(`Sample quantities auto-populated based on master config`);
        }
      }
    };

    applySampleMaster();
  }, [purchaseFormData.items[0]?.qty]);

  // Handle user selection change
  const handleUserChange = (selectedOption: UserOption | null) => {
    setSelectedUser(selectedOption);
    setPurchaseFormData(prev => ({
      ...prev,
      createdById: selectedOption?.id || user?.id || user?._id || '',
    }));
  };

  useEffect(() => {
    if (user && !selectedUser) {
      const currentUser: UserOption = {
        id: user._id || user.id,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
      };
      setSelectedUser(currentUser);
      setPurchaseFormData(prev => ({
        ...prev,
        createdById: user._id || user.id,
      }));
    }
  }, [user]);

  // Handle Visual Inspection Change
  const handleVisualInspectionChange = (
    productId: string,
    parameterId: string,
    field: "observation" | "status" | "remark",
    value: string,
  ) => {
    const key = `${productId}-${parameterId}`;

    setVisualInspections((prev) => {
      const current = prev[key] || {
        productId,
        parameterId,
        observation: "ok",
        status: "pass",
        remark: "",
      };

      let newObservation = current.observation;
      let newStatus = current.status;

      if (field === "observation") {
        newObservation = value as "ok" | "no";
        newStatus = value === "ok" ? "pass" : "fail";
      } else if (field === "status") {
        newStatus = value as "pass" | "fail";
        newObservation = value === "pass" ? "ok" : "no";
      } else if (field === "remark") {
        return {
          ...prev,
          [key]: {
            ...current,
            remark: value,
          },
        };
      }

      return {
        ...prev,
        [key]: {
          ...current,
          observation: newObservation,
          status: newStatus,
        },
      };
    });
  };

  // Helper function for auto calculate
  const round = (num: number) => Number(num.toFixed(2));

  const calculateSampleStatus = (
    sampleMeasurements: Record<string, string>,
    dimensionalData: any[],
  ): "pass" | "fail" | null => {

    for (const dim of dimensionalData) {
      const rawValue = sampleMeasurements[dim.id];

      if (rawValue === undefined || rawValue.trim() === "") {
        return null;
      }

      const enteredValue = round(Number(rawValue));
      if (isNaN(enteredValue)) {
        return null;
      }

      const valueType = dim.value_type;

      if (valueType === 'nominal') {
        continue;
      }

      const specificValue = round(Number(dim.specific_value));
      // const tolerance = round(Number(dim.tolerence_level));


      let min, max;

      switch (valueType) {
        case '+':
          min = -Infinity;
          max = specificValue;
          break;

        case '-':
          min = specificValue;
          max = Infinity;
          break;

        // case '+-':
        // default:
        //   min = round(specificValue - tolerance);
        //   max = round(specificValue + tolerance);
        //   break;

        case "+-": {
          const toleranceValue = String(
            dim.tolerence_level || ""
          ).trim();

          // -----------------------------------------
          // UNEQUAL BILATERAL TOLERANCE
          // Example: +0.30/-0.15
          // -----------------------------------------
          if (toleranceValue.includes("/")) {

            const [upperToleranceRaw, lowerToleranceRaw] =
              toleranceValue.split("/");

            const upperTolerance = Math.abs(
              Number(upperToleranceRaw.replace("+", "").trim())
            );

            const lowerTolerance = Math.abs(
              Number(lowerToleranceRaw.replace("-", "").trim())
            );

            if (
              isNaN(upperTolerance) ||
              isNaN(lowerTolerance)
            ) {
              return null;
            }

            max = round(
              specificValue + upperTolerance
            );

            min = round(
              specificValue - lowerTolerance
            );

          } else {

            // -----------------------------------------
            // EXISTING EQUAL ± TOLERANCE
            // Example: 0.15
            // -----------------------------------------
            const tolerance = round(
              Number(toleranceValue)
            );

            if (isNaN(tolerance)) {
              return null;
            }

            min = round(
              specificValue - tolerance
            );

            max = round(
              specificValue + tolerance
            );
          }

          break;
        }

        default:
          return null;
      }

      const isValid = enteredValue >= min && enteredValue <= max;

      if (!isValid) {
        return "fail";
      }
    }

    return dimensionalData.length > 0 ? "pass" : null;
  };

  // Handle Dimensional Measurement Changes
  const handleDimensionalMeasurementChange = (
    _productId: string,
    parameterId: string,
    sampleNumber: number,
    value: string,
  ) => {
    setDimensionalSamples((prev) =>
      prev.map((sample) => {
        if (sample.sampleNumber !== sampleNumber) return sample;

        const updatedMeasurements = {
          ...sample.measurements,
          [parameterId]: value,
        };

        const status = calculateSampleStatus(
          updatedMeasurements,
          purchaseFormData.items[0]?.dimentional_data || [],
        );

        return {
          ...sample,
          measurements: updatedMeasurements,
          status,
        };
      }),
    );
  };

  // Handle Generate List
  const handleGenerateList = () => {
    if (
      !purchaseFormData.variableSample ||
      purchaseFormData.variableSample < 1
    ) {
      toast.error("Please enter a valid variable sample quantity");
      return;
    }

    setGeneratedListData({
      variableSample: purchaseFormData.variableSample,
      isGenerated: true,
    });

    // Initialize samples with the correct structure
    const samples: DimensionalSample[] = [];
    for (let i = 0; i < purchaseFormData.variableSample; i++) {
      samples.push({
        sampleNumber: i + 1,
        cavity: "",
        measurements: {},
        // instruments: {},
        status: null,
      });
    }
    setDimensionalSamples(samples);

    setTimeout(() => {
      document.getElementById("dimensional-check-section")?.scrollIntoView({
        behavior: "smooth",
      });
    }, 100);
  };

  useEffect(() => {
    fetchAdminUsers();
    if (purchaseId) {
      fetchPurchase();
    }

    const fetchNextId = async () => {
      const res = await axios.get(`${Constants.GET_NEXT_DOC_ID}/IIR`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      setNextIIR(res.data.data.id);
    };

    fetchNextId()
  }, []);

  // Load instrument options for AsyncSelect
  const loadInstrumentOptions = async (inputValue: string): Promise<InstrumentOption[]> => {
    if (!inputValue) return [];

    try {
      const response = await axios.get(`${Constants.GET_RECENT_INSTRUMENTS_WITH_SEARCH_URL}`, {
        params: { search: inputValue, limit: 100, page: 1 },
        headers: { 'Authorization': `Bearer ${token}` }
      });

      return response.data.data.map((instrument: any) => ({
        value: instrument.instrumentId,
        label: instrument.instrumentName,
        instrumentName: instrument.instrumentName
      }));
    } catch (error) {
      console.error("Error fetching Instruments:", error);
      return [];
    }
  };

  const fetchPurchase = async () => {
    try {
      setIsFetching(true);
      const response = await axios.get(
        `${Constants.FETCH_IIR_DETAILS_URL}/${purchaseId}?itemId=${itemId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      const data = response.data.data;

      if (data) {
        if (data.billTo) {
          let _supplier = { id: data.billTo.id, name: data.billTo.name };
          handleSupplierChange(_supplier);
        }

        if (data.billFrom) {
          let _admin = { id: data.billFrom.id, name: data.billFrom.name };
          handleAdminChange(_admin);
        }

        setPurchaseFormData((prev) => ({
          ...prev,
          grnId: data.grnId,
          purchaseId: data.purchaseId || "",
          purchaseOrderId: data.purchaseOrderId || "",
          userId: user?.id || "",
          billFrom: data.billFrom?.id || "",
          billTo: data.billTo?.id || "",
          purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
          iirNumber: data.iir.iirNumber || nextIIR,
          iirDate: isAdmin ? (data.iir.iirDate ? new Date(data.iir.iirDate) : new Date()) : new Date(),
          status: data.status || "",
          billOfEntry: data.billOfEntry || "",
          invoiceNumber: data.invoiceNumber || "",
          grnNumber: data.grnNumber || "",
          grnDate: data.grnDate ? new Date(data.grnDate) : new Date(),
          variableSample: data.iir.variableSample || 0,
          attributeSample: data.iir.attributeSample || 0,
          shippingTo: data.shippingTo || "",
          receiverName: data.receiverName || "",
          receiverPhone: data.receiverPhone || "",
          items: data.items.map((item: any) => ({
            ...item,
            qtyReceived: item.qtyReceived || item.qty || 0,
          })) || [],
          testReportReceived: data.iir.testReportReceived || null,
          isRohsApplication: data.iir.isRohsApplication || null,
          subAssembliesChecked: data.iir.subAssembliesChecked || null,
          subAssembliesAvlb: data.iir.subAssembliesAvlb,
          lotStatus: data.iir.lotStatus || null,
          acceptedQty: data.iir.acceptedQty || 0,
          rejectedQty: data.iir.rejectedQty || 0,
          iirRemarks: data.iir.iirRemarks || "",
          note: data.iir.note || "If any material is approved under deviation get the approval from MR or customer",
          instNo: data.iir.instNo || "",
        }));

        // Load visual inspection responses if they exist
        if (data.iir.visualInspections) {
          const inspectionsMap: Record<string, any> = {};
          data.iir.visualInspections.forEach((insp: any) => {
            const key = `${insp.productId}-${insp.parameterId}`;
            inspectionsMap[key] = insp;
          });
          setVisualInspections(inspectionsMap);
        }

        // Load dimensional samples if they exist with instruments per parameter
        if (data.iir?.dimensionalSamples && data.iir.dimensionalSamples.length > 0) {
          const dimensionalParams = data.items[0]?.dimentional_data || [];

          const samples = data.iir.dimensionalSamples.map((sample: any) => {
            // Create measurements object
            const measurements: { [key: string]: string } = {};

            // Create instruments object
            const instruments: { [key: string]: { instrumentId: string | null; instrumentName: string | null } } = {};

            // Map array values to parameter IDs for measurements
            if (sample.measuredValues && Array.isArray(sample.measuredValues)) {
              dimensionalParams.forEach((param: any, index: number) => {
                if (index < sample.measuredValues.length) {
                  measurements[param.id] = sample.measuredValues[index];
                }
              });
            }

            return {
              sampleNumber: sample.sampleNumber,
              cavity: sample.cavity || "",
              measurements: measurements,
              instruments: instruments,
              status: sample.status || null,
            };
          });

          setDimensionalSamples(samples);
          setGeneratedListData({
            variableSample: samples.length,
            isGenerated: true,
          });
        }

        // Load instruments
        if (data.iir?.instruments && Array.isArray(data.iir.instruments) && data.iir.instruments.length > 0) {
          const dimensionalParams = data.items[0]?.dimentional_data || [];
          const shared: typeof sharedInstruments = {};

          // Map each instrument to its corresponding parameter by index
          data.iir.instruments.forEach((instrument: any, index: number) => {
            const param = dimensionalParams[index];
            if (param && instrument) {
              shared[param.id] = {
                instrumentId: instrument.instrumentId || null,
                instrumentName: instrument.instrumentName || null,
              };
            }
          });

          setSharedInstruments(shared);
        }
      }
    } catch (error) {
      console.error("Error fetching purchase order:", error);
    } finally {
      setIsFetching(false);
    }
  };

  // Handle Cavity Change
  const handleCavityChange = (sampleNumber: number, value: string) => {
    setDimensionalSamples((prev) =>
      prev.map((sample) => {
        if (sample.sampleNumber !== sampleNumber) return sample;
        return {
          ...sample,
          cavity: value,
        };
      })
    );
  };

  // Handle instrument change for a specific sample and parameter
  const handleParameterInstrumentChange = (
    parameterId: string,
    selectedOption: InstrumentOption | null
  ) => {
    setSharedInstruments(prev => ({
      ...prev,
      [parameterId]: {
        instrumentId: selectedOption?.value || null,
        instrumentName: selectedOption?.instrumentName || null,
      }
    }));
  };

  const handleAdminChange = async (user: OptionType) => {
    setSelectedAdmin(user);
    try {
      setIsFetching(true);
      const response = await axios.get(
        `${Constants.FETCH_COMPANY_SETTINGS_URL}/${user.id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setPurchaseFormData((prev) => ({ ...prev, billFrom: user.id }));
      setCompanyDetails(response.data.data);
    } catch (error) {
      setCompanyDetails(null);
      setSelectedAdmin(null);
      setPurchaseFormData((prev) => ({ ...prev, billFrom: "" }));
    } finally {
      setIsFetching(false);
    }
  };

  const handleSupplierChange = async (user: OptionType) => {
    setSelectedSupplier(user);
    try {
      setIsFetching(true);
      const response = await axios.get(
        `${Constants.FETCH_SUPPLIER_BY_ID_URL}/${user.id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setPurchaseFormData((prev) => ({ ...prev, billTo: user.id }));
      setSupplierDetails(response.data.data);
    } catch (error) {
      setSupplierDetails(null);
      setSelectedSupplier(null);
      setPurchaseFormData((prev) => ({ ...prev, billTo: "" }));
    } finally {
      setIsFetching(false);
    }
  };

  const handleFormChange = async (field: keyof PurchaseFormData, value: any) => {

    setPurchaseFormData((prev) => {
      if (field === "variableSample") {
        const num = Number(value);
        if (num > 25) return prev;
        return { ...prev, variableSample: num };
      }

      if (field === "lotStatus") {
        const invoiceQty = prev.items[0]?.qty || 0;

        if (value === "accepted") {
          setIsBreakDownModalOpen(false);
          setBreakDownData([])
          return {
            ...prev,
            lotStatus: value,
            acceptedQty: invoiceQty,
            rejectedQty: 0
          };
        } else if (value === "deviation") {
          setIsBreakDownModalOpen(true);
          return {
            ...prev,
            lotStatus: value,
            acceptedQty: invoiceQty,
            rejectedQty: 0
          };
        }
        else if (value === "rejected") {
          setIsBreakDownModalOpen(false);
          setBreakDownData([])
          return {
            ...prev,
            lotStatus: value,
            acceptedQty: 0,
            rejectedQty: invoiceQty
          };
        }
      }

      return { ...prev, [field]: value };
    });
    if (value === "deviation" && field === "lotStatus") {
      setIsBreakDownModalOpen(true);
      try {
        const response = await axios.get(Constants.GET_GRNBREAKDOWN_DEVIATION, {
          params: {
            grnId: purchaseFormData.grnId,
            itemId: purchaseFormData.items[0]?.id,
          },
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = response.data.data;

        setBreakDownData(
          data.map((item: any) => ({
            id: item._id,
            productId: item.productId,
            note: item.note || "",
            qty: item.quantity || 0,
            traceability: item.traceability || "",
          }))
        );
      } catch (err) {
        console.error(err);
        setBreakDownData([]);
      }
    }
  };

  const handleBreakDownQtyChange = (id: string, qty: number) => {
    const total = breakDownData.reduce(
      (sum, item) => sum + (item.id === id ? qty : item.qty),
      0
    );

    const invoiceQty = purchaseFormData.items[0]?.qty || 0;

    if (total > invoiceQty) {
      toast.warning("Breakdown quantity cannot exceed invoice quantity.");
      return;
    }

    setBreakDownData((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, qty } : item
      )
    );
  };

  const fetchAdminUsers = async () => {
    try {
      const response = await axios.get(`${Constants.FETCH_USERS_URL}/1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.data.length > 0) {
        const formattedUsers = response.data.data.map((user: any) => ({
          id: user.id,
          name: `${user.firstName} ${user.lastName}`,
        }));
        setAdminUsers(formattedUsers);
      } else {
        setAdminUsers([]);
      }
    } catch (error) {
      console.error("Error fetching admin users:", error);
    }
  };

  useEffect(() => {
    const fetchSuppliersByQuery = async () => {
      try {
        const response = await axios.get(Constants.FETCH_SUPPLIER_FOR_BILL_URL, {
          params: { search: debouncedSupplierSearchTerm, limit: 100, page: 1 },
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.data.data.length > 0) {
          const formattedSuppliers = response.data.data.map(
            (supplier: any) => ({
              id: supplier.id,
              name: `${supplier.firstName} ${supplier.lastName}`,
            }),
          );
          setSuppliers(formattedSuppliers);
        } else {
          setSuppliers([]);
        }
      } catch (error) {
        console.error("Error fetching suppliers:", error);
      }
    };
    fetchSuppliersByQuery();
  }, [debouncedSupplierSearchTerm, token]);

  const validatePurchaseOrderData = () => {
    const newErrors: { [key: string]: string } = {};

    if (!purchaseFormData.purchaseDate)
      newErrors.purchaseDate = "Purchase date is required.";
    if (!purchaseFormData.status.trim())
      newErrors.status = "Status is required.";
    if (!purchaseFormData.billFrom.trim())
      newErrors.billFrom = "Bill from is required.";
    if (!purchaseFormData.billTo.trim())
      newErrors.billTo = "Bill to is required.";

    const hasItemPopulated = purchaseFormData.items.some(
      (item) => item.name.trim() !== "",
    );
    if (!hasItemPopulated) newErrors.items = "At least one item is required.";

    let hasQtyError = false;
    purchaseFormData.items.forEach((item) => {
      if (item.name.trim() !== "") {
        const qtyReceived =
          item.qtyReceived !== undefined && item.qtyReceived !== null
            ? item.qtyReceived
            : item.qty;

        if (qtyReceived > item.qty) {
          hasQtyError = true;
        }
      }
    });

    setFormErrors(newErrors);
    return { errors: newErrors, hasQtyError };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const validationResult = validatePurchaseOrderData();
    const { errors, hasQtyError } = validationResult;

    if (hasQtyError) {
      toast.error("Received quantity cannot exceed ordered quantity for any item.");
      return;
    }

    if (!purchaseFormData.testReportReceived) {
      toast.error("Please select Test report received / Inspection Report");
      return;
    }

    if (!purchaseFormData.isRohsApplication) {
      toast.error("Please select ROHS application status");
      return;
    }

    if (Object.keys(errors).length > 0) {
      const firstErrorField = Object.keys(errors)[0];
      const firstErrorElement = document.querySelector(
        `[name="${firstErrorField}"]`,
      ) as HTMLInputElement | null;
      firstErrorElement?.focus();
      return;
    }

    setShowConfirmModal(true);
  };

  const savePurchaseOrder = async () => {
    const formData = new FormData();

    const breakDownPayload = {
      grnId: purchaseFormData.grnId,
      itemId: purchaseFormData.items[0]?.id,
      breakdown: breakDownData,
    };

    formData.append("breakDownData", JSON.stringify(breakDownPayload));

    if (purchaseFormData.items.length > 0) {
      formData.append("itemId", purchaseFormData.items[0].id);
    }

    for (const [key, value] of Object.entries(purchaseFormData)) {
      if (key === "items") {
        continue;
      }

      if (value instanceof Date) {
        const year = value.getFullYear();
        const month = String(value.getMonth() + 1).padStart(2, "0");
        const day = String(value.getDate()).padStart(2, "0");
        formData.append(key, `${year}-${month}-${day}`);
      } else if (
        key === "dimensionalCheckData" ||
        key === "visualInspections"
      ) {
        continue;
      } else if (
        typeof value !== "object" &&
        value !== undefined &&
        value !== null
      ) {
        formData.append(key, String(value));
      }
    }

    const visualInspectionData = Object.values(visualInspections).map(
      (inspection) => ({
        productId: inspection.productId,
        parameterId: inspection.parameterId,
        observation: inspection.observation,
        status: inspection.status,
        remark: inspection.remark || "",
      }),
    );

    visualInspectionData.forEach((inspection, index) => {
      Object.entries(inspection).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(`visualInspections[${index}][${key}]`, String(value));
        }
      });
    });

    const requiredVisualParams =
      purchaseFormData.items[0]?.visual_inspection_paramters || [];

    const visualInspectionValues = Object.values(visualInspections);

    if (visualInspectionValues.length === 0) {
      toast.error("Please complete all Visual Inspections");
      return;
    }

    if (visualInspectionValues.length !== requiredVisualParams.length) {
      toast.error("Please select OK or NO for all Visual Inspections");
      return;
    }

    const hasEmptyObservation = visualInspectionValues.some(
      (inspection: any) =>
        inspection.observation !== "ok" &&
        inspection.observation !== "no",
    );

    if (hasEmptyObservation) {
      toast.error("Please select OK or NO for all Visual Inspections");
      return;
    }

    let instrumentsArray: any[] = [];

    // Add Dimensional Check Data with instruments per parameter
    const dimensionalDataArray = dimensionalSamples.map((sample) => {
      const dimensionalParams = purchaseFormData.items[0]?.dimentional_data || [];

      const valuesArray = dimensionalParams.map((param: any) =>
        sample.measurements[param.id] || ""
      );

      // Use sharedInstruments instead of per-sample instruments
      instrumentsArray = dimensionalParams.map((param: any) => ({
        instrumentId: sharedInstruments[param.id]?.instrumentId || null,
        instrumentName: sharedInstruments[param.id]?.instrumentName || null,
      }));

      return {
        productId: purchaseFormData.items[0]?.id || "",
        sampleNumber: sample.sampleNumber,
        cavity: sample.cavity || "",
        status: sample.status,
        measuredValues: valuesArray,
        // instruments: instrumentsArray,
      };
    });

    if (dimensionalDataArray.length > 0) {
      formData.append("dimensionalMeasurements", JSON.stringify(dimensionalDataArray));
      formData.append("sharedInstruments", JSON.stringify(instrumentsArray));
    }

    try {
      setIsSaving(true);
      await axios.post(
        `${Constants.UPDATE_IIR_URL}/${purchaseFormData.grnId}`,
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        },
      );

      toast.success("IIR updated successfully.");
      navigate("/admin/iir");
    } catch (error: any) {
      if (error.response) {
        toast.error(error.response.data?.message || "Something went wrong.");
      } else {
        toast.error("Network error. Please try again.");
      }
      console.error("Error updating IIR:", error);
    } finally {
      setIsSaving(false);
      setShowConfirmModal(false);
    }
  };

  return (
    <div className="md:p-4 bg-white-50 min-h-screen border border-gray-200 rounded">
      <form onSubmit={handleSubmit}>
        <div className="max-w-7xl mx-auto space-y-4">
          {/* Header */}
          <div className="flex justify-between items-center mb-2">
            <h1 className="text-2xl font-bold text-gray-950">Edit IIR</h1>
            <img
              src={systemSettings?.company.siteLogo}
              alt=""
              className="w-32"
            />
          </div>

          {/* Top Section: PO Details & Logo */}
          <div className="w-full">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full">
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">IIR No</label>
                <input
                  type="text"
                  value={nextIIR}
                  readOnly
                  className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <DateInput
                  label="IIR Date"
                  value={purchaseFormData.iirDate}
                  onChange={(newDate) => handleFormChange("iirDate", newDate)}
                  isRequired
                  readOnly={!isAdmin}
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">Order ID</label>
                <input
                  type="text"
                  value={purchaseFormData.purchaseOrderId}
                  readOnly
                  className="border bg-gray-100 border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">Order Date</label>
                <input
                  type="date"
                  value={purchaseFormData.purchaseDate ? purchaseFormData.purchaseDate.toISOString().split("T")[0] : ""}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">Bill of entry NO. Date</label>
                <input
                  type="text"
                  value={purchaseFormData.billOfEntry}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">Invoice No</label>
                <input
                  type="text"
                  value={purchaseFormData.invoiceNumber}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">GRN Number</label>
                <input
                  type="text"
                  id="grn-no"
                  value={purchaseFormData.grnNumber}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700">GRN Date</label>
                <input
                  type="date"
                  value={purchaseFormData.grnDate ? purchaseFormData.grnDate.toISOString().split("T")[0] : ""}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600 cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Variable Sample & Attribute Sample */}
          <div className="bg-white col-span-2 p-4 rounded-lg border border-gray-200">
            <div className="grid grid-cols-2 gap-4 w-full">
              <div className="w-full">
                <div className="flex justify-between items-center">
                  <label htmlFor="variable-sample" className="block text-sm font-medium text-gray-700">
                    Variable Sample Qty
                    {sampleMasterConfig && (
                      <span className="ml-2 text-xs text-purple-600">
                        (Auto: {sampleMasterConfig.variableSample})
                      </span>
                    )}
                  </label>
                  {sampleMasterConfig && (
                    <button
                      type="button"
                      onClick={() => {
                        setPurchaseFormData(prev => ({
                          ...prev,
                          variableSample: sampleMasterConfig.variableSample,
                          attributeSample: sampleMasterConfig.attributeSample
                        }));
                      }}
                      className="text-xs text-purple-600 hover:text-purple-800"
                    >
                      Reset to Master
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  id="variable-sample"
                  max={25}
                  min={0}
                  value={purchaseFormData.variableSample}
                  onChange={(e) => handleFormChange("variableSample", Number(e.target.value))}
                  onWheel={(e) => (e.target as HTMLInputElement).blur()}
                  className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                  required
                />
              </div>

              <div className="w-full">
                <div className="flex justify-between items-center">
                  <label htmlFor="attribute-sample" className="block text-sm font-medium text-gray-700">
                    Attribute Sample Qty
                    {sampleMasterConfig && (
                      <span className="ml-2 text-xs text-purple-600">
                        (Auto: {sampleMasterConfig.attributeSample})
                      </span>
                    )}
                  </label>
                </div>
                <input
                  type="number"
                  id="attribute-sample"
                  min={0}
                  value={purchaseFormData.attributeSample || 0}
                  onChange={(e) => handleFormChange("attributeSample", e.target.value)}
                  onWheel={(e) => (e.target as HTMLInputElement).blur()}
                  className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 mt-4">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium text-gray-700">
                  Test report received / Inspection Report <span className="text-red-500">*</span>
                </span>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="testReport"
                    value="yes"
                    checked={purchaseFormData.testReportReceived === "yes"}
                    onChange={(e) => handleFormChange("testReportReceived", e.target.value)}
                    className="h-4 w-4"
                  />
                  Yes
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="testReport"
                    value="no"
                    checked={purchaseFormData.testReportReceived === "no"}
                    onChange={(e) => handleFormChange("testReportReceived", e.target.value)}
                    className="h-4 w-4"
                  />
                  No
                </label>
              </div>
              <div className="flex items-center gap-4 pl-2">
                <span className="text-sm font-medium text-gray-700">
                  Is the Part ROHS application <span className="text-red-500">*</span>
                </span>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="isRohs"
                    value="yes"
                    checked={purchaseFormData.isRohsApplication === "yes"}
                    onChange={(e) => handleFormChange("isRohsApplication", e.target.value)}
                    className="h-4 w-4"
                  />
                  Yes
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="isRohs"
                    value="no"
                    checked={purchaseFormData.isRohsApplication === "no"}
                    onChange={(e) => handleFormChange("isRohsApplication", e.target.value)}
                    className="h-4 w-4"
                  />
                  No
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleGenerateList}
                className="mt-4 bg-purple-600 text-white px-4 py-2 rounded-md hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                Generate List
              </button>
            </div>
          </div>

          {/* Billing Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <h3 className="font-bold text-gray-950">Bill To</h3>
              <div className="mt-4">
                {selectedAdmin && companyDetails && (
                  <AdminCard
                    logoUrl={companyDetails.siteLogo}
                    companyName={companyDetails.companyName}
                    city={companyDetails.city?.name}
                    state={companyDetails.state?.name}
                    address={companyDetails.address}
                  />
                )}
              </div>
            </div>

            <div className="bg-white p-4 rounded-lg border border-gray-200">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-gray-950">Bill From</h3>
              </div>
              <div className="mt-4">
                {selectedSupplier && supplierDetails && (
                  <SupplierCard
                    profileImage={supplierDetails.profileImage}
                    supplier_name={supplierDetails.supplier_name}
                    supplier_email={supplierDetails.supplier_email}
                    supplier_phone={supplierDetails.supplier_phone}
                    supplier_gst={supplierDetails.supplier_gst}
                    fc_id={supplierDetails.fc_id}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Items & Details Section */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              {formErrors?.items && <span className="text-red-500 text-sm">{formErrors.items}</span>}
              <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                <thead className="bg-gray-950 text-white">
                  <tr>
                    <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Name</th>
                    <th className="p-3 text-left text-sm font-semibold">Unit</th>
                    <th className="p-3 text-left text-sm font-semibold">Invoice Qty</th>
                    <th className="p-3 text-left text-sm font-semibold">Qty Received</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseFormData.items.map((item) => (
                    <tr key={item.id} className="bg-white text-gray-950 border-b border-gray-200 hover:bg-gray-50 text-sm">
                      <td className="p-3">
                        <input type="text" value={item.name} className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600" placeholder="Product name" readOnly />
                      </td>
                      <td className="p-3">
                        <input type="text" value={item.unit} className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600" placeholder="Unit" readOnly />
                      </td>
                      <td className="p-3">
                        <input type="number" min="1" value={item.qty} className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600" readOnly />
                      </td>
                      <td className="p-3">
                        <input
                          type="number"
                          min="0"
                          max={item.qty}
                          value={item.qtyReceived !== undefined && item.qtyReceived !== null ? item.qtyReceived : ""}
                          placeholder={`Default: ${item.qty}`}
                          className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                          readOnly
                        />
                      </td>
                    </tr>
                  ))}
                  {purchaseFormData.items.length === 0 && (
                    <tr className="bg-white text-gray-950">
                      <td className="p-3 font-medium text-center" colSpan={4}>No Items Selected</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* VISUAL INSPECTION PARAMETERS */}
          <div id="dimensional-check-section" className="bg-white rounded-lg border border-gray-200">
            <h1 className="p-1 text-lg text-center font-bold text-gray-700">VISUAL INSPECTION PARAMETERS</h1>
            <div className="p-3">
              <table className="w-full border-separate border-spacing-0 overflow-x-auto">
                <thead className="bg-gray-950 text-white">
                  <tr>
                    <th className="p-3 text-left text-sm font-semibold rounded-tl-md w-56">Visual Check as mentions in spec sheet[CHECK PARAMETERS]</th>
                    <th className="p-3 text-left text-sm font-semibold">Specification</th>
                    <th className="p-3 text-left text-sm font-semibold">Observation</th>
                    <th className="p-3 text-left text-sm font-semibold">Measurement Technique</th>
                    <th className="p-3 text-left text-sm font-semibold">Status</th>
                    <th className="p-3 text-left text-sm font-semibold">Remarks if any</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseFormData.items.flatMap((product) =>
                    product.visual_inspection_paramters?.map((item) => {
                      const responseKey = `${product.id}-${item.id}`;
                      return (
                        <tr key={`${product.id}-${item.id}`} className="bg-white text-gray-950 border-b border-gray-200 hover:bg-gray-50 text-sm">
                          <td className="p-3">
                            <input type="text" value={item.parameter_check} className="border border-gray-300 bg-gray-100 rounded-md px-2 py-1 w-full text-gray-950" readOnly />
                          </td>
                          <td className="p-3">
                            <input type="text" value={item.specification} className="border border-gray-300 bg-gray-100 rounded-md px-2 py-1 w-full text-gray-950" readOnly />
                          </td>
                          <td className="p-3">
                            <select
                              value={visualInspections[responseKey]?.observation ?? ""}
                              onChange={(e) => handleVisualInspectionChange(product.id, item.id, "observation", e.target.value)}
                              className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                            >
                              <option value="" disabled>Select</option>
                              <option value="ok">OK</option>
                              <option value="no">NO</option>
                            </select>
                          </td>
                          <td className="p-3">
                            <input type="text" value={item.measurement_technique} className="border border-gray-300 bg-gray-100 rounded-md px-2 py-1 w-full text-gray-950" readOnly />
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                // onClick={() => handleVisualInspectionChange(product.id, item.id, "status", "pass")}
                                className={`px-3 py-1 text-xs font-medium rounded-l-md ${visualInspections[responseKey]?.status === "pass" ? "bg-green-600 text-white border-green-600" : "bg-gray-200 text-gray-800"}`}
                              >
                                Pass
                              </button>
                              <button
                                type="button"
                                // onClick={() => handleVisualInspectionChange(product.id, item.id, "status", "fail")}
                                className={`px-3 py-1 text-xs font-medium rounded-r-md ${visualInspections[responseKey]?.status === "fail" ? "bg-red-600 text-white border-red-600" : "bg-gray-200 text-gray-800"}`}
                              >
                                Fail
                              </button>
                            </div>
                          </td>
                          <td className="p-3">
                            <input
                              type="text"
                              value={visualInspections[responseKey]?.remark || ""}
                              onChange={(e) => handleVisualInspectionChange(product.id, item.id, "remark", e.target.value)}
                              className="border border-gray-300 rounded-md px-2 py-1 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
                              placeholder="Remark"
                            />
                          </td>
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dimensional Check WITH INSTRUMENTS PER PARAMETER */}
          <div className="bg-white rounded-lg border border-gray-200">
            <h1 className="p-1 text-lg text-center font-bold text-gray-700">DIMENSIONAL CHECK</h1>
            <div className="p-3 overflow-x-auto border border-gray-300 rounded-lg">
              {generatedListData.isGenerated ? (
                <table className="w-full border-separate border-spacing-0">
                  <thead className="bg-gray-950 text-white">
                    <tr>
                      <th className="p-3 text-left text-sm font-semibold rounded-tl-md">Measurement / Inspection Parameter</th>
                      {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                        <th key={`${item.id}-header`} className="p-3 text-center text-sm font-semibold border-l">
                          {item.inspection_parameter}
                        </th>
                      ))}

                      <th className="p-3 text-center text-sm font-semibold border-l">Cavity</th>

                      <th className="p-3 text-center text-sm font-semibold border-l rounded-tr-md">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Specified Value Row */}
                    <tr className="bg-gray-50">
                      <td className="p-3 font-semibold text-sm border-r">Specified Value</td>
                      {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                        <td key={`${item.id}-spec`} className="p-3 text-center border-r">{item.specific_value}</td>
                      ))}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Cavity */}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Status */}
                    </tr>

                    {/* Tolerance Level Row */}
                    <tr>
                      <td className="p-3 font-semibold text-sm border-r">Tolerance Level</td>
                      {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                        <td key={`${item.id}-tol`} className="p-3 text-center border-r">
                          {/* {symbolMap[item.value_type] || item.value_type} {item.tolerence_level} */}
                          {item.value_type === "+-" && item.tolerence_level.includes("/")
                            ? item.tolerence_level
                            : `${symbolMap[item.value_type] || item.value_type} ${item.tolerence_level}`
                          }
                        </td>
                      ))}
                      <td className="p-3 text-center border-r"></td> {/* Empty for Cavity */}
                      <td className="p-3 text-center border-r"></td> {/* Empty for Status */}
                    </tr>

                    {/* Unit Row */}
                    <tr className="bg-gray-50">
                      <td className="p-3 font-semibold text-sm border-r">Unit</td>
                      {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                        <td key={`${item.id}-unit`} className="p-3 text-center border-r">{item.unit}</td>
                      ))}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Cavity */}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Status */}
                    </tr>

                    {/* Sample Rows with Instruments */}
                    {dimensionalSamples.map((sample) => (
                      <Fragment key={`sample-group-${sample.sampleNumber}`}>
                        {/* Sample Measurement Row */}
                        <tr className="border-t hover:bg-gray-50">
                          <td className="p-3 font-semibold text-sm bg-gray-100 border-r">Sample #{sample.sampleNumber}</td>
                          {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                            <td key={`${item.id}-sample-${sample.sampleNumber}`} className="p-2 border-r">
                              <input
                                type="text"
                                value={sample.measurements[item.id] || ""}
                                onChange={(e) => handleDimensionalMeasurementChange(
                                  purchaseFormData.items[0]?.id || "",
                                  item.id,
                                  sample.sampleNumber,
                                  e.target.value
                                )}
                                className="border border-gray-300 rounded-md px-2 py-1 w-20 text-sm text-center focus:outline-none focus:ring-1 focus:ring-purple-600 mx-auto"
                                placeholder="Value"
                              />
                            </td>
                          ))}
                          <td className="p-2 border-r">
                            <input
                              type="text"
                              value={sample.cavity || ""}
                              onChange={(e) => handleCavityChange(sample.sampleNumber, e.target.value)}
                              className="border border-gray-300 rounded-md px-2 py-1 w-20 text-sm text-center focus:outline-none focus:ring-1 focus:ring-purple-600 mx-auto"
                              placeholder="Cavity"
                            />
                          </td>
                          <td className="p-2 border-r">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                // onClick={() => {
                                //   setDimensionalSamples(prev =>
                                //     prev.map(s => s.sampleNumber === sample.sampleNumber ? { ...s, status: "pass" } : s)
                                //   );
                                // }}
                                className={`px-3 py-1 text-xs font-medium rounded-l-md ${sample.status === "pass" ? "bg-green-600 text-white" : "bg-gray-200 text-gray-800"}`}
                              >
                                Pass
                              </button>
                              <button
                                type="button"
                                // onClick={() => {
                                //   setDimensionalSamples(prev =>
                                //     prev.map(s => s.sampleNumber === sample.sampleNumber ? { ...s, status: "fail" } : s)
                                //   );
                                // }}
                                className={`px-3 py-1 text-xs font-medium rounded-r-md ${sample.status === "fail" ? "bg-red-600 text-white" : "bg-gray-200 text-gray-800"}`}
                              >
                                Fail
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Instrument Row for this sample - one dropdown per parameter */}
                        {/* <tr className="bg-gray-50">
                          <td className="p-3 font-semibold text-sm border-r">Instrument Used</td>
                          {purchaseFormData.items[0]?.dimentional_data?.map((item) => (
                            <td key={`instrument-${sample.sampleNumber}-${item.id}`} className="p-2 border-r">
                              <AsyncSelect
                                cacheOptions
                                loadOptions={loadInstrumentOptions}
                                defaultOptions
                                menuPortalTarget={document.body}
                                menuPosition="fixed"
                                value={sample.instruments?.[item.id]?.instrumentId ? {
                                  value: sample.instruments[item.id].instrumentId,
                                  label: sample.instruments[item.id].instrumentName,
                                  instrumentName: sample.instruments[item.id].instrumentName
                                } : null}
                                onChange={(newValue) => {
                                  handleSampleParameterInstrumentChange(
                                    sample.sampleNumber,
                                    item.id,
                                    newValue as InstrumentOption | null
                                  );
                                }}
                                placeholder="Select instrument..."
                                isClearable
                                noOptionsMessage={({inputValue}) => inputValue ? "No instruments found" : "Type to search instruments"}
                                className="react-select-container min-w-45 z-9999"
                                classNamePrefix="react-select"
                                styles={{
                                  control: (base) => ({
                                    ...base,
                                    borderColor: '#d1d5db',
                                    boxShadow: "none",
                                    '&:hover': {borderColor: '#7539ff'},
                                    minHeight: "38px",
                                  }),
                                  menuPortal: (base) => ({
                                    ...base,
                                    zIndex: 9999,
                                  }),
                                }}
                              />
                            </td>
                          ))}
                          <td className="p-3 text-center border-r bg-gray-50"></td>
                        </tr> */}
                      </Fragment>
                    ))}
                    {/* Single Instrument Row - after all samples */}
                    <tr className="bg-gray-50">
                      <td className="p-3 font-semibold text-sm border-r">Instrument Used</td>
                      {purchaseFormData.items[0]?.dimentional_data?.map((item, index) => (
                        <td key={index} className="p-2 border-r">
                          <AsyncSelect
                            cacheOptions
                            loadOptions={loadInstrumentOptions}
                            defaultOptions
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                            value={sharedInstruments[item.id]?.instrumentId ? {
                              value: sharedInstruments[item.id].instrumentId,
                              label: sharedInstruments[item.id].instrumentName,
                              instrumentName: sharedInstruments[item.id].instrumentName
                            } : null}
                            onChange={(newValue) => {
                              handleParameterInstrumentChange(
                                item.id,
                                newValue as InstrumentOption | null
                              );
                            }}
                            placeholder="Select instrument..."
                            isClearable
                            noOptionsMessage={({ inputValue }) =>
                              inputValue ? "No instruments found" : "Type to search instruments"
                            }
                            className="react-select-container min-w-45 z-9999"
                            classNamePrefix="react-select"
                            styles={{
                              control: (base) => ({
                                ...base,
                                borderColor: '#d1d5db',
                                boxShadow: "none",
                                '&:hover': { borderColor: '#7539ff' },
                                minHeight: "38px",
                              }),
                              menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                            }}
                          />
                        </td>
                      ))}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Cavity */}
                      <td className="p-3 text-center border-r bg-gray-50"></td> {/* Empty for Status */}
                    </tr>
                  </tbody>
                </table>
              ) : (
                <div className="text-center py-4 text-gray-500">
                  Click "Generate List" to create the dimensional check table
                </div>
              )}
            </div>
          </div>

          {/* Sub-Assembly Section */}
          <div className="bg-white col-span-2 p-6 rounded-xl border border-gray-200 space-y-6">
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">INST NO</label>
                  <input
                    type="text"
                    value={purchaseFormData.instNo || ""}
                    onChange={(e) => handleFormChange("instNo", e.target.value)}
                    className="border border-gray-300 rounded-lg px-4 py-2 w-full text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>
            </div>

            {/* Sub-Assemblies Checked */}
            <div className="flex items-center gap-6">
              <span className="text-sm font-semibold text-gray-700">Is Sub-Assemblies Checked <span className="text-red-500">*</span></span>
              <div className="flex gap-6">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="subAssembliesChecked"
                    value="yes"
                    checked={purchaseFormData.subAssembliesChecked === "yes"}
                    onChange={(e) => handleFormChange("subAssembliesChecked", e.target.value)}
                    className="h-4 w-4"
                  />
                  Yes
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="subAssembliesChecked"
                    value="no"
                    checked={purchaseFormData.subAssembliesChecked === "no"}
                    onChange={(e) => handleFormChange("subAssembliesChecked", e.target.value)}
                    className="h-4 w-4"
                  />
                  No
                </label>
              </div>
            </div>

            {/* Number of Sub-Assemblies */}
            <div className="flex gap-6 items-center">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Number of Sub-Assemblies Available</label>
              <input
                type="number"
                max={25}
                min={0}
                value={purchaseFormData.subAssembliesAvlb || 0}
                onChange={(e) => handleFormChange("subAssembliesAvlb", Number(e.target.value))}
                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                className="border border-gray-300 rounded-lg px-4 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 w-50"
                required
              />
            </div>

            {/* Lot Status */}
            <div className="flex items-center gap-6">
              <span className="text-sm font-semibold text-gray-700">Lot Status <span className="text-red-500">*</span></span>
              <div className="flex gap-6">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="lotStatus"
                    value="accepted"
                    checked={purchaseFormData.lotStatus === "accepted"}
                    onChange={(e) => handleFormChange("lotStatus", e.target.value)}
                    className="h-4 w-4"
                  />
                  Accepted
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="lotStatus"
                    value="rejected"
                    checked={purchaseFormData.lotStatus === "rejected"}
                    onChange={(e) => handleFormChange("lotStatus", e.target.value)}
                    className="h-4 w-4"
                  />
                  Rejected
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="lotStatus"
                    value="deviation"
                    checked={purchaseFormData.lotStatus === "deviation"}
                    onChange={(e) => handleFormChange("lotStatus", e.target.value)}
                    className="h-4 w-4"
                  />
                  Accepted Under Deviation
                </label>
              </div>
            </div>

            {breakDownData.length > 0 && (

              <div className="mt-4 overflow-x-auto">
                <span className="text-sm mb-5 font-semibold text-gray-700">Traceability Adjustment</span>

                <table className="min-w-full border-gray-300">
                  <thead className="bg-black">
                    <tr>
                      <th className="border text-white px-3 py-2">Traceability</th>
                      <th className="border text-white px-3 py-2">Quantity</th>
                      <th className="border text-white px-3 py-2">Note</th>
                    </tr>
                  </thead>

                  <tbody>
                    {breakDownData.map((item) => (
                      <tr key={item.id}>
                        <td className="border border-gray-300 px-3 py-2">{item.traceability}</td>

                        <td className="border border-gray-300 px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                            value={item.qty}
                            onChange={(e) =>
                              handleBreakDownQtyChange(item.id, Number(e.target.value))
                            }
                            className="w-24 rounded border-gray-300 bg-gray-20 border px-2 py-1"
                          />
                        </td>

                        <td className="border  border-gray-300 px-3 py-2">{item.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Accepted, Rejected Qty */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm font-semibold text-gray-700">Accepted Qty</span>
                <input
                  type="number"
                  min={0}
                  onWheel={(e) => (e.target as HTMLInputElement).blur()}
                  value={purchaseFormData.acceptedQty || 0}
                  readOnly={purchaseFormData.lotStatus !== "deviation"}
                  onChange={(e) => {
                    const acceptedQty = Number(e.target.value);

                    const breakDownTotal = breakDownData.reduce(
                      (sum, item) => sum + item.qty,
                      0
                    );
                    if (acceptedQty > breakDownTotal) {
                      toast.warning(
                        `Accepted Qty cannot be greater than Breakdown Qty (${breakDownTotal}).`
                      );
                      return;
                    }
                    setPurchaseFormData((prev) => ({
                      ...prev,
                      acceptedQty,
                      rejectedQty: (prev.items[0]?.qty || 0) - acceptedQty,
                    }));
                  }}
                  className={`border rounded-lg px-4 py-2 w-full text-gray-900 focus:outline-none ${purchaseFormData.lotStatus === "deviation"
                    ? "border-gray-300 bg-white"
                    : "border-gray-300 bg-gray-100 cursor-not-allowed"
                    }`}
                />
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700">Rejected Qty</span>
                <input
                  type="number"
                  min={0}
                  value={purchaseFormData.rejectedQty || 0}
                  readOnly
                  className="border border-gray-300 bg-gray-100 rounded-lg px-4 py-2 w-full text-gray-900 focus:outline-none cursor-not-allowed"
                />
              </div>
              <div>
                <span className="text-sm font-semibold text-gray-700">UOM</span>
                <input
                  type="text"
                  value={purchaseFormData?.items[0]?.unit || 0}
                  className="border border-gray-300 bg-gray-100 rounded-lg px-4 py-2 w-full text-gray-900 focus:outline-none cursor-not-allowed"
                  readOnly
                />
              </div>
            </div>

            {/* Remark */}
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700">Remarks if any</label>
              <textarea
                value={purchaseFormData.iirRemarks || ""}
                onChange={(e) => handleFormChange("iirRemarks", e.target.value)}
                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
              />
            </div>

            {/* Note */}
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700">Note</label>
              <input
                type="text"
                value={purchaseFormData.note || ""}
                onChange={(e) => handleFormChange("note", e.target.value)}
                className="border border-gray-300 rounded-md px-4 py-2 w-full text-gray-950 focus:outline-none focus:ring-1 focus:ring-purple-600"
              />
            </div>

            {/* User */}
            <div className="mt-4">
              <UserSelect
                value={selectedUser}
                onChange={handleUserChange}
                label="User"
                placeholder="Search and select user..."
                error={formErrors?.createdById}
                required={false}
                isClearable
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end mt-4 gap-3">
          <button
            type="button"
            onClick={() => navigate("/admin/iir")}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 cursor-pointer"
          >
            Cancel
          </button>
          <SubmitButton isDisabled={isSaving} isLoading={isSaving} mode="edit" />
        </div>
      </form>

      <ConfirmationModal
        isOpen={showConfirmModal}
        title="Confirm Update"
        message="Are you sure you want to update this IIR? Please verify all details before continuing."
        confirmText="Yes, Update"
        cancelText="Cancel"
        onConfirm={savePurchaseOrder}
        onCancel={() => setShowConfirmModal(false)}
        isLoading={isSaving}
      />

      {isFetching && <FullPageLoader />}
    </div>
  );
};

export default EditIir;