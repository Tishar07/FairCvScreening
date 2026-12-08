import { useQuery } from "@tanstack/react-query";
import { getDepartments } from "../../Services/departmentServices";

export const useGetDepartment = () =>{
    return useQuery({
        queryKey:["departmentList"],
        queryFn:getDepartments
    });
};
