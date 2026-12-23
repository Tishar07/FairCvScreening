import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getChatCvs, uploadPendingChatCvs } from "../Services/driveService";

export const useChatCvs = () => {
    return useQuery({
        queryKey: ["chatCvs"],
        queryFn: getChatCvs,
        staleTime: 30 * 1000,
    });
};

export const useUploadPendingChatCvs = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: uploadPendingChatCvs,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["chatCvs"] });
        },
    });
};
