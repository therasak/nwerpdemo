import { LogOut, User, Menu, UserCircle, FileText, ShoppingCart, UserPlus, Truck, Plus } from 'lucide-react';
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import type { RootState } from '../../../store';
import { logout } from '../../../store/auth/authSlice';
interface HeaderProps {
    toggleSidebar: () => void;
}

const AdminHeader = ({ toggleSidebar }: HeaderProps) => {
    const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
    const { user } = useSelector((state: RootState) => state.auth);
    const [open, setOpen] = useState(false);
    const navigate = useNavigate();
    const actions = [
        { label: "New Invoice", icon: <FileText size={18} />, onClick: () => navigate("/admin/invoices/create-invoice") },
        { label: "New Purchase Order", icon: <ShoppingCart size={18} />, onClick: () => navigate("/admin/purchase-orders/new") },
        { label: "New Customer", icon: <UserPlus size={18} />, onClick: () => navigate("/admin/customers/new") },
        { label: "New Supplier", icon: <Truck size={18} />, onClick: () => navigate("/admin/suppliers") },
    ];
    const dispatch = useDispatch();
    const handleLogout = () => {
        dispatch(logout());
        localStorage.removeItem('systemSettings');
    }
    return (
        <header className="flex items-center justify-between px-4 py-1 bg-white-500 shadow z-0">
            <div className="flex items-center">
                <button onClick={toggleSidebar} className="text-gray-500 focus:outline-none cursor-pointer">
                    <Menu className="w-6 h-6" />
                </button>
            </div>

            <div className="flex items-center space-x-2">
                <div className="relative">
                    {/* Main Button */}
                    <button
                        onClick={() => setOpen(!open)}
                        className="hidden md:flex items-center justify-center w-10 h-10 bg-purple-600 text-white rounded-full hover:bg-gray-950 transition"
                    >
                        <Plus size={24} />
                    </button>
                    {/* Dropdown */}
                    {open && (
                        <div className="absolute right-0 mt-2 w-44 bg-white shadow-lg rounded-lg border border-gray-100 z-50">
                            {actions.map((action) => (
                                <button
                                    key={action.label}
                                    onClick={() => {
                                        action.onClick();
                                        setOpen(false);
                                    }}
                                    className="flex items-center gap-2 w-full px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 transition"
                                >
                                    {action.icon}
                                    {action.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="relative">
                    <button
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        className="flex items-center space-x-2 focus:outline-none  rounded-full p-1 cursor-pointer"
                        aria-expanded={isDropdownOpen}
                        aria-haspopup="true"
                    >
                        <div className={
                            user?.profileImageUrl ?
                                `w-10 h-10 border-2 border-purple-600 text-white rounded-full flex items-center justify-center text-lg font-semibold`
                                : `w-10 h-10 bg-linear-to-br from-purple-600 to-blue-500 text-white rounded-full flex items-center justify-center text-lg font-semibold`
                        }>
                            {user?.profileImageUrl ? (
                                <img
                                    src={user.profileImageUrl}
                                    alt="User"
                                    className="w-8 h-8 rounded-full"
                                />
                            )
                                :
                                <UserCircle className="w-6 h-6" />
                            }
                        </div>
                    </button>

                    {isDropdownOpen && (
                        <div
                            className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg ring-1 ring-black ring-opacity-5 divide-y divide-gray-100 transform origin-top-right animate-fade-in-up z-999"
                            onMouseLeave={() => setIsDropdownOpen(false)}
                            role="menu"
                            aria-orientation="vertical"
                            aria-labelledby="user-menu-button"
                        >
                            <div className="px-4 py-3" role="none">
                                <p className="text-sm font-medium text-gray-950 truncate" role="none">
                                    {user?.firstName + " " + user?.lastName || "Guest User"}
                                </p>
                                <p className="text-sm text-gray-500 truncate" role="none">
                                    {user?.email || "guest@example.com"}
                                </p>
                            </div>
                            <div className="py-1" role="none">
                                <Link
                                    to="/admin/settings/profile"
                                    className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 rounded-md mx-2 transition-colors duration-200"
                                    role="menuitem"
                                >
                                    <User className="w-4 h-4 mr-3 text-gray-400" />
                                    Profile
                                </Link>
                                <a href='#'
                                    onClick={handleLogout}
                                    className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 rounded-md mx-2 transition-colors duration-200 cursor-pointer"
                                    role="menuitem"
                                >
                                    <LogOut className="w-4 h-4 mr-3 text-gray-400" />
                                    Logout
                                </a>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default AdminHeader;