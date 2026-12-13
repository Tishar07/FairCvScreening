import axios from "axios"

const api = axios.create({
    baseURL: import.meta.env.VITE_SERVER_URL,
    headers:{
        "Content-Type":"application/json"
    }
});

api.interceptors.request.use((config)=>{
    const token = localStorage.getItem("access_token")

    if (token){
        config.headers.Authorization=`Bearer ${token}`
    }
    if (config.data instanceof FormData) {
        if (typeof config.headers.delete === "function") {
            config.headers.delete("Content-Type");
        } else {
            delete config.headers["Content-Type"];
        }
    }
    return config
})

export default api;