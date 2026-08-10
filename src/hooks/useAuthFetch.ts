import { useMemo } from "react";
import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from "axios";

interface PendindRequest {
    resolve:(response:any)=>void;
    reject:(error:unknown)=>void;
}

export default function useAuthFetch(){

    let isRefreshing= false;
    let refreshPromise:Promise<number>|null=null;
    
    const ApiBaseUrl = import.meta.env.VITE_API_BASE_URL;
    
    const authFetch = async (url:string, options?:RequestInit):Promise<Response> =>{
        let response = await fetch(url, {...options, credentials: "include"});

        if(response.status == 403){
            if(!isRefreshing){
                isRefreshing = true;
                refreshPromise = refresh()
            }

            const refreshStatus = await refreshPromise;

            isRefreshing=false;
            refreshPromise=null;

            if(refreshStatus==200){
                response = await fetch(url, {...options, credentials: "include"});
            }
        }
        return response;
    }

    const refresh = async ():Promise<number>=>{
        return 10;
    }
    
    // Memoize the axios instance so its identity is stable across renders.
    // This lets consumers call `api.get/post/patch(...)` instead of `API().get(...)`.
    const api = useMemo(() => {
        let isRefreshing = false;
        let requestQueue: PendindRequest[] = [];

        const instance = axios.create({
            baseURL: `${ApiBaseUrl}/admin`,
            timeout: 5000,
            headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
            },
            withCredentials: true,
        });

        const processQueue = (error: unknown) => {
            requestQueue.forEach((p) => {
                if (error) p.reject(error);
                else p.resolve(error);
            });
            requestQueue = [];
        };

        instance.interceptors.response.use(
            (response) => response,
            async (error: AxiosError) => {
                const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

                if (error.response?.status !== 403) {
                    return Promise.reject(error);
                }

                if (error.config?.url?.includes("/auth/refresh")) {
                    return Promise.reject(error);
                }

                if (originalRequest._retry) return Promise.reject(error);

                if (isRefreshing) {
                    return new Promise<AxiosResponse>((resolve, reject) => {
                        requestQueue.push({ resolve, reject });
                    })
                        .then(() => instance(originalRequest))
                        .catch((err) => Promise.reject(err));
                }

                originalRequest._retry = true;
                isRefreshing = true;

                try {
                    await instance.get("/auth/refresh", {
                        baseURL: ApiBaseUrl,
                        withCredentials: true,
                    });

                    processQueue(null);

                    return instance(originalRequest);
                } catch (refreshErr) {
                    processQueue(refreshErr);
                    return Promise.reject(refreshErr);
                } finally {
                    isRefreshing = false;
                }
            }
        );

        return instance;
    }, [ApiBaseUrl]);

   const Logout = async ()=>{
        await api.post("/logout", null)
   }
    return {api, Logout, authFetch };
}