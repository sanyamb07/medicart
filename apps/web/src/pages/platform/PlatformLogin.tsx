import { useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import StaffSignIn from "../../components/StaffSignIn";

export default function PlatformLogin() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-6 text-white">
          <span className="h-9 w-9 rounded-xl bg-brand-600 flex items-center justify-center">
            <ShieldCheck size={18} />
          </span>
          <span className="text-lg font-bold">MediCart Platform</span>
        </div>
        <StaffSignIn dark onSignedIn={() => navigate("/platform/businesses")} />
        <p className="text-center text-xs text-slate-500 mt-4">
          Platform owner access only. Business staff sign in at <span className="text-slate-400">/admin</span>.
        </p>
      </div>
    </div>
  );
}
