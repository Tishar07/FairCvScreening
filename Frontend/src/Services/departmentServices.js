import api from "../API/axios";

export const getDepartments = async()=>{
    try{
        const res = await api.get("/departments/list_departments")
        const deptList = res.data.map(department => ({
            id: department.id,
            name: department.name
        }));
        
        return deptList
    }catch (error){
        throw new Error(error.response?.data?.detail || "Failed to fetch department");
    }
}