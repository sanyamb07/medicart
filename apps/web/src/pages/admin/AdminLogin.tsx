import { useNavigate } from "react-router-dom";
import StaffSignIn from "../../components/StaffSignIn";

export default function AdminLogin() {
  const navigate = useNavigate();

  return (
    <div className="max-w-sm mx-auto px-4 py-16">
      <h1 className="text-xl font-bold text-slate-900 mb-1">Staff sign in</h1>
      <p className="text-slate-500 text-sm mb-6">MediCart admin dashboard</p>
      <StaffSignIn onSignedIn={() => navigate("/admin/orders")} />
    </div>
  );
}
