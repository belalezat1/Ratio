import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons'; // Built-in icons
import { useEffect, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, RefreshControl, SafeAreaView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { analyzeSentiment } from '@/lib/sentiment';

// Define the shape of a Reply
type Reply = {
  id: number;
  content: string;
  created_at: string;
};

// Define the shape of a Post (now including replies!)
type Post = {
  id: number;
  content: string;
  valid_count: number;
  ratio_count: number;
  toxicity_score: number;
  replies: Reply[]; 
};

export default function FeedScreen() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [newTake, setNewTake] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  
  // Track which post is currently being replied to
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    fetchPosts();
  }, []);

  async function fetchPosts() {
    setRefreshing(true);
    // Fetch posts AND their linked replies
    const { data, error } = await supabase
      .from('posts')
      .select('*, replies(*)') 
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Supabase Error:", error.message);
    } else {
      // Sort replies by newest first for each post
      const postsWithSortedReplies = data?.map(post => ({
        ...post,
        replies: post.replies ? post.replies.sort((a: Reply, b: Reply) => b.id - a.id) : []
      }));
      setPosts(postsWithSortedReplies || []);
    }
    setRefreshing(false);
  }

  // --- POST ACTIONS ---

  async function handleCreatePost() {
    if (!newTake.trim()) return;

    const result = analyzeSentiment(newTake);
    
    const { error } = await supabase
      .from('posts')
      .insert({ 
        content: newTake, 
        toxicity_score: result.score 
      });

    if (error) Alert.alert("Error", error.message);
    else {
      setNewTake('');
      fetchPosts(); 
    }
  }

  async function handleDeletePost(id: number) {
    Alert.alert(
      "Delete Post?",
      "Are you sure? This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            // Optimistic UI update (remove from screen instantly)
            setPosts(current => current.filter(p => p.id !== id));
            
            // Delete from DB
            const { error } = await supabase.from('posts').delete().eq('id', id);
            if (error) Alert.alert("Error deleting", error.message);
          }
        }
      ]
    );
  }

  // type remains 'valid' / 'ratio' for database columns, but buttons now read
  // "Agree" and "Disagree" to make the interaction less corny.
  async function handleVote(id: number, currentCount: number, type: 'valid' | 'ratio') {
    const column = type === 'valid' ? 'valid_count' : 'ratio_count';
    
    // Optimistic UI
    setPosts(current => 
      current.map(p => p.id === id ? { ...p, [column]: p[column] + 1 } : p)
    );

    // DB Update
    await supabase.from('posts').update({ [column]: currentCount + 1 }).eq('id', id);
  }

  // --- REPLY ACTIONS ---

  async function handleSubmitReply(postId: number) {
    if (!replyText.trim()) return;

    // 1. Insert Reply to DB
    const { error } = await supabase
      .from('replies')
      .insert({ post_id: postId, content: replyText });

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      // 2. Clear input and refresh
      setReplyText('');
      setReplyingToId(null);
      fetchPosts();
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-950">
      
      {/* Header */}
      <View className="px-5 pt-12 pb-4 border-b border-slate-800 bg-slate-900 flex-row justify-between items-center">
        <Text className="text-4xl font-black text-white tracking-tighter">
          RATIO<Text className="text-red-500">.</Text>
        </Text>
        <TouchableOpacity onPress={fetchPosts}>
          <Ionicons name="reload-circle" size={28} color="#64748B" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"} 
        className="flex-1"
      >
        <FlatList 
          data={posts}
          keyExtractor={item => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={fetchPosts} tintColor="#fff" />}
          contentContainerStyle={{ padding: 16, paddingBottom: 150 }}
          renderItem={({ item }) => {
            const isRatioed = item.ratio_count > item.valid_count;
            const isReplying = replyingToId === item.id;
            
            return (
              <View className={`mb-6 p-5 rounded-2xl border-l-4 shadow-sm ${
                isRatioed ? 'bg-red-950/20 border-l-red-500' : 'bg-slate-900 border-l-emerald-500' 
              }`}>
                
                {/* Post Header: Content & Delete */}
                <View className="flex-row justify-between items-start mb-3">
                  <Text className="text-white text-xl font-bold leading-7 flex-1 mr-4">
                    {item.content}
                  </Text>
                  
                  {/* DELETE BUTTON */}
                  <TouchableOpacity onPress={() => handleDeletePost(item.id)} className="opacity-50">
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                  </TouchableOpacity>
                </View>

                {/* Tags */}
                {item.toxicity_score < 0 && (
                  <View className="bg-orange-950/50 self-start px-2 py-1 rounded mb-4 border border-orange-500/30">
                    <Text className="text-[10px] text-orange-400 font-black uppercase">⚠️ Spicy Take</Text>
                  </View>
                )}

                {/* Action Buttons */}
                <View className="flex-row gap-3">
                  <TouchableOpacity 
                    onPress={() => handleVote(item.id, item.valid_count, 'valid')}
                    className="flex-1 bg-slate-800 py-3 rounded-xl flex-row justify-center items-center active:bg-emerald-900"
                  >
                    <Text className="text-emerald-400 font-black text-xs mr-2">Agree</Text>
                    <Text className="text-white font-bold">{item.valid_count}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity 
                    onPress={() => handleVote(item.id, item.ratio_count, 'ratio')}
                    className="flex-1 bg-slate-800 py-3 rounded-xl flex-row justify-center items-center active:bg-red-900"
                  >
                    <Text className="text-red-400 font-black text-xs mr-2">Disagree</Text>
                    <Text className="text-white font-bold">{item.ratio_count}</Text>
                  </TouchableOpacity>
                  
                  {/* REPLY TOGGLE BUTTON */}
                  <TouchableOpacity 
                    onPress={() => setReplyingToId(isReplying ? null : item.id)}
                    className={`px-4 py-3 rounded-xl justify-center items-center ${isReplying ? 'bg-slate-700' : 'bg-slate-800'}`}
                  >
                    <Ionicons name="chatbubble-outline" size={20} color="white" />
                  </TouchableOpacity>
                </View>

                {/* REPLIES SECTION */}
                {item.replies && item.replies.length > 0 && (
                  <View className="mt-4 pt-4 border-t border-slate-800/50">
                    {item.replies.map(reply => (
                      <View key={reply.id} className="mb-2 flex-row">
                        <View className="w-0.5 h-full bg-slate-700 mr-3 rounded-full" />
                        <Text className="text-slate-400 text-sm flex-1">{reply.content}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {/* REPLY INPUT FIELD (Shows when Reply button clicked) */}
                {isReplying && (
                  <View className="mt-4 flex-row gap-2">
                    <TextInput 
                      className="flex-1 bg-slate-950 text-white px-3 py-2 rounded-lg border border-slate-700"
                      placeholder="Write a reply..."
                      placeholderTextColor="#64748B"
                      value={replyText}
                      onChangeText={setReplyText}
                      autoFocus
                    />
                    <TouchableOpacity 
                      onPress={() => handleSubmitReply(item.id)}
                      className="bg-blue-600 px-4 rounded-lg justify-center"
                    >
                      <Ionicons name="send" size={16} color="white" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />

        {/* Main Post Input */}
        <View className="p-4 bg-slate-900/95 border-t border-slate-800">
          <View className="flex-row gap-3">
            <TextInput 
              className="flex-1 bg-slate-800 text-white px-4 py-3 rounded-xl border border-slate-700 font-medium text-lg"
              placeholder="Drop a hot take..."
              placeholderTextColor="#64748B"
              value={newTake}
              onChangeText={setNewTake}
              onSubmitEditing={handleCreatePost}
            />
            <TouchableOpacity 
              onPress={handleCreatePost}
              className="bg-white px-6 rounded-xl justify-center items-center active:opacity-80"
            >
              <Text className="font-black text-slate-900">POST</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}