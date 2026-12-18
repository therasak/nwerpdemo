import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Eye, 
  EyeOff, 
  // Copy, 
  // Check 
} from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import { loginUser } from "../../../store/auth/authSlice";
import type { RootState, AppDispatch } from "../../../store";
import logoImage from "@assets/images/logoo.jpeg";

const LoginPage: React.FC = () => {

  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberMe, setRememberMe] = useState<boolean>(true);
  // const [isCopied, setIsCopied] = useState<boolean>(false);

  const { isLoading, error, isAuthenticated } = useSelector(
    (state: RootState) => state.auth
  );

  const dispatch: AppDispatch = useDispatch();
  const navigate = useNavigate();
  const { data: systemSettings } = useSelector((state: RootState) => state.systemSettings);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/admin/dashboard");
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    e.preventDefault();
    const resultAction = await dispatch(loginUser({ email, password }));
    if (loginUser.fulfilled.match(resultAction)) {
      navigate("/");
    }
  };

  // const handleCopy = (): void => {
  //   const demoEmail = "admin@gmail.com";
  //   const demoPassword = "admin@123";

  //   // Prefill form fields
  //   setEmail(demoEmail);
  //   setPassword(demoPassword);

  //   // Copy to clipboard
  //   const credentials = `Email: ${demoEmail}\nPassword: ${demoPassword}`;
  //   navigator.clipboard
  //     .writeText(credentials)
  //     .then(() => {
  //       setIsCopied(true);
  //       setTimeout(() => setIsCopied(false), 2000);
  //     })
  //     .catch((err) => console.error("Failed to copy text: ", err));
  // };


  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50 px-4">
      <div className="w-full max-w-md p-6 md:p-8 bg-white rounded-xl shadow-md space-y-6">
        {/* Logo + Brand */}
        <div className="flex items-center justify-center gap-2">
          <img src={systemSettings?.company.siteLogo ?? logoImage} alt="Logo" className="w-82.5" />
        </div>

        {/* Heading */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900">Welcome Back</h1>
          <p className="text-sm text-gray-500 mt-1">
            Sign in to access the dashboard
          </p>
        </div>

        {/* Error */}
        {error && (
          <div className="p-3 text-sm text-red-700 bg-red-100 border border-red-300 rounded-lg">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-700"
            >
              Email Address
            </label>
            <input
              id="email"
              type="email"
              placeholder="Eg. example@nextwiring.co.in"
              value={email}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setEmail(e.target.value)
              }
              required
              className="w-full px-3 py-2 mt-1 text-gray-700 bg-gray-50 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-gray-700"
            >
              Password
            </label>
            <div className="relative mt-1">
              <input
                id="password"
                placeholder="*********"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setPassword(e.target.value)
                }
                required
                className="w-full px-3 py-2 text-gray-700 bg-gray-50 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-700"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* Remember me + Forgot */}
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                id="remember_me"
                name="remember_me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  setRememberMe(e.target.checked)
                }
                className="h-4 w-4 accent-purple-600 rounded focus:ring-purple-600"
              />

              Remember me
            </label>
            <a
              href="#"
              className="text-sm hidden font-medium text-purple-600 hover:text-purple-600"
            >
              Forgot Password?
            </a>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 text-white font-semibold bg-purple-600 rounded-md hover:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-600 disabled:bg-purple-400 disabled:cursor-not-allowed transition-all duration-300"
          >
            {isLoading ? "Logging in..." : "Login"}
          </button>
        </form>

        {/* Demo credentials */}
        {/* <div className="p-3 bg-purple-50 border border-purple-200 rounded-md">
          <div className="flex justify-between items-center text-sm text-gray-700">
            <div>
              <p>
                <span className="font-medium">Email:</span>{" "}
                admin@gmail.com
              </p>
              <p>
                <span className="font-medium">Password:</span> admin@123
              </p>
            </div>
            <button
              onClick={handleCopy}
              className="p-2 text-gray-500 hover:text-purple-600 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-600"
            >
              {isCopied ? (
                <Check className="text-green-600" size={18} />
              ) : (
                <Copy size={18} />
              )}
            </button>
          </div>
        </div> */}
      </div>
    </div>
  );
};

export default LoginPage;
