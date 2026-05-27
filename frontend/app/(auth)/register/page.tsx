"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import { Eye, EyeOff, Zap, ShieldAlert, Sparkles } from "lucide-react";
import { useAuthStore } from "../../../stores/useAuthStore";
import { useSettingsStore } from "../../../stores/useSettingsStore";

const registerSchema = zod.object({
  username: zod.string().min(3, "Username must be at least 3 characters"),
  password: zod.string().min(6, "Password must be at least 6 characters"),
  confirmPassword: zod.string().min(6, "Confirm password is required"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type RegisterFormValues = zod.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const { mockMode, apiUrl } = useSettingsStore();
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setLoading(true);
    setErrorMessage("");
    try {
      if (mockMode) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        login("mock-jwt-token-12345", values.username);
        router.push("/");
      } else {
        const response = await fetch(`${apiUrl}/api/v1/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: values.username, password: values.password }),
        });

        if (response.ok) {
          const data = await response.json();
          // Log in automatically after registering
          login(data.access_token, values.username);
          router.push("/");
        } else {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || "Registration failed.");
        }
      }
    } catch (err: any) {
      console.error("Registration failed:", err);
      setErrorMessage(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#09090b] px-4">
      <div className="w-full max-w-md bg-[#121214] border border-border rounded-xl shadow-2xl p-8">
        
        {/* Header Icon */}
        <div className="flex flex-col items-center mb-8">
          <div className="h-12 w-12 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center mb-3">
            <Zap className="h-6 w-6 text-primary fill-primary animate-pulse" />
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">Create Account</h2>
          <p className="text-xs text-muted-foreground mt-1 text-center">
            Sign up to start auditing and configuring your local developer RAG
          </p>
        </div>

        {/* Error Alert Box */}
        {errorMessage && (
          <div className="mb-6 p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-xs text-destructive flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Username */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Username</label>
            <input
              type="text"
              {...register("username")}
              className="bg-[#18181b] border border-border rounded-lg text-sm px-3.5 py-2.5 text-white placeholder-muted-foreground outline-none focus:ring-1 focus:ring-primary"
              placeholder="e.g. coder_bob"
            />
            {errors.username && (
              <span className="text-[10px] text-destructive">{errors.username.message}</span>
            )}
          </div>

          {/* Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                {...register("password")}
                className="w-full bg-[#18181b] border border-border rounded-lg text-sm px-3.5 py-2.5 text-white placeholder-muted-foreground outline-none focus:ring-1 focus:ring-primary pr-10"
                placeholder="At least 6 characters"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3.5 text-muted-foreground hover:text-white transition"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && (
              <span className="text-[10px] text-destructive">{errors.password.message}</span>
            )}
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Confirm Password</label>
            <input
              type="password"
              {...register("confirmPassword")}
              className="w-full bg-[#18181b] border border-border rounded-lg text-sm px-3.5 py-2.5 text-white placeholder-muted-foreground outline-none focus:ring-1 focus:ring-primary pr-10"
              placeholder="Confirm password"
            />
            {errors.confirmPassword && (
              <span className="text-[10px] text-destructive">{errors.confirmPassword.message}</span>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/95 text-white text-sm font-semibold py-3 rounded-lg shadow-md hover:shadow-primary/20 transition flex items-center justify-center"
          >
            {loading ? "Creating..." : "Sign Up"}
          </button>
        </form>

        <div className="text-center mt-6 text-xs text-muted-foreground">
          <span>Already have an account? </span>
          <Link href="/login" className="text-primary hover:underline font-semibold">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
