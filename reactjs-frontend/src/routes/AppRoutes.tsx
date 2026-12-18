import { Navigate, Route, Routes } from "react-router-dom";
import AdminRoute from "./AdminRoute";
import AdminRegister from "@pages/admin/auth/AdminRegister";
import SetupOrganizationInfo from "@pages/admin/auth/SetupOrganizationInfo";
import { useSetupStatus } from "@context/SetupStatusContext";

const AppRoutes = () => {
    const { status, isLoading } = useSetupStatus();

    if (isLoading) return <></>;

    const storedStatus = sessionStorage.getItem("setupStatus");
    const currentStatus = storedStatus
        ? JSON.parse(storedStatus)
        : status;

    const { new_register, company_settings } = currentStatus;

    // Fully setup -> admin pages only
    if (!new_register && !company_settings) {
        return (
            <Routes>
                <Route path="/admin/*" element={<AdminRoute />} />
                <Route
                    path="/documentation"
                    element={
                        <iframe
                            src="/documentation/index.html"
                            style={{ width: "100%", height: "100vh", border: "none" }}
                            title="Documentation"
                        />
                    }
                />
                <Route
                    path="/landing"
                    element={
                        <iframe
                            src="/landing/index.html"
                            style={{ width: "100%", height: "100vh", border: "none" }}
                            title="Landing"
                        />
                    }
                />
                <Route path="*" element={<Navigate to="/admin" />} />
            </Routes>
        );
    }

    // User registered but company setup not done -> setup page only
    if (!new_register && company_settings) {
        return (
            <Routes>
                <Route path="/setup" element={<SetupOrganizationInfo />} />
                <Route path="*" element={<Navigate to="/setup" />} />
            </Routes>
        );
    }

    // Fresh install -> register page only
    if (new_register) {
        return (
            <Routes>
                <Route path="/register" element={<AdminRegister />} />
                <Route path="*" element={<Navigate to="/register" />} />
            </Routes>
        );
    }

    return <Navigate to="/register" />;
};

export default AppRoutes;
