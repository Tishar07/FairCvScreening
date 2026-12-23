import {
    useInfiniteQuery,
    useMutation,
    useQueryClient,
} from "@tanstack/react-query";
import { sendChatMessage } from "../API/ChatAPI";
import {
    deleteConversation,
    getConversations,
} from "../Services/conversationService";

export const useSendChatMessage = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: sendChatMessage,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["conversations"] });
            queryClient.invalidateQueries({ queryKey: ["chatCvs"] });
            if (data?.session_id) {
                queryClient.invalidateQueries({
                    queryKey: ["conversationMessages", data.session_id],
                });
            }
        },
    });
};

export const useConversations = (pageSize = 15) => {
    return useInfiniteQuery({
        queryKey: ["conversations", pageSize],
        queryFn: ({ pageParam = 1 }) => getConversations(pageParam, pageSize),
        initialPageParam: 1,
        getNextPageParam: (lastPage) =>
            lastPage?.has_more ? lastPage.page + 1 : undefined,
    });
};

export const useDeleteConversation = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: deleteConversation,
        onSuccess: (_data, conversationId) => {
            queryClient.invalidateQueries({ queryKey: ["conversations"] });
            queryClient.removeQueries({
                queryKey: ["conversationMessages", conversationId],
            });
        },
    });
};
