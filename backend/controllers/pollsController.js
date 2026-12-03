
// backend/controllers/pollsController.js
const Post = require('../models/Post');
const PollVote = require('../models/PollVote');
const mongoose = require('mongoose');

// --- 1. CREATE POLL ---
exports.createPollPost = async (req, res) => {
  try {
    const { question, options = [], expiresAt } = req.body;
    const cleanQuestion = String(question || '').trim().slice(0, 300);
    const cleanOptions = (Array.isArray(options) ? options : [])
      .map((opt) => String(opt || '').trim().slice(0, 120))
      .filter(Boolean);

    if (!cleanQuestion || cleanOptions.length < 2 || cleanOptions.length > 6) {
      return res.status(400).json({ message: 'Polls require a question and between 2 and 6 options.' });
    }

    let expiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    if (expiresAt) {
      const parsedExp = new Date(expiresAt);
      const maxExp = Date.now() + 30 * 24 * 60 * 60 * 1000;
      if (Number.isNaN(parsedExp.getTime()) || parsedExp.getTime() <= Date.now() + 60000) {
        return res.status(400).json({ message: 'Poll expiry must be a future timestamp.' });
      }
      expiry = new Date(Math.min(parsedExp.getTime(), maxExp));
    }

    // Create the post with the new lightweight schema (counts only, no user IDs array)
    const post = await Post.create({
      user: req.user._id,
      content: cleanQuestion, // Storing question in content allows it to be searchable via standard text index
      poll: {
        question: cleanQuestion,
        options: cleanOptions.map((text) => ({
          text,
          count: 0 // Initialize count to 0
        })),
        expiresAt: expiry
      }
    });

    await post.populate('user', 'name avatar');
    
    // Emit real-time event
    const io = req.app.get('io');
    if (io) io.emit('post:created', post);

    res.status(201).json(post);
  } catch (err) {
    console.error('Create poll error:', err);
    res.status(500).json({ message: 'Server error creating poll' });
  }
};

// --- 2. VOTE (Transactional & Scalable, with standalone Mongo fallback) ---
exports.vote = async (req, res) => {
  const { id } = req.params;
  const { index } = req.body;
  const userId = req.user._id;
  const optIndex = Number(index);
  if (!Number.isInteger(optIndex) || optIndex < 0) {
    return res.status(400).json({ message: 'Invalid option index' });
  }

  let session = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
  } catch (_) {
    if (session) {
      try { session.endSession(); } catch (__) {}
    }
    session = null;
  }
  const sessionOpts = session ? { session } : {};

  try {
    // 1. Fetch Post to validate existence and expiry
    const postQuery = Post.findById(id);
    if (session) postQuery.session(session);
    const post = await postQuery;
    if (!post || !post.poll) throw new Error('Poll not found');
    
    if (post.poll.expiresAt && new Date() > new Date(post.poll.expiresAt)) {
      throw new Error('Poll has ended');
    }

    if (optIndex < 0 || optIndex >= post.poll.options.length) {
      throw new Error('Invalid option index');
    }

    // 2. Check if user already voted on this poll
    const voteQuery = PollVote.findOne({ postId: id, userId });
    if (session) voteQuery.session(session);
    const existingVote = await voteQuery;
    
    if (existingVote) {
      // A. User clicked the SAME option they already chose -> Do nothing (or return current state)
      if (existingVote.optionIndex === optIndex) {
        if (session) await session.abortTransaction();
        return res.json(post); 
      }
      
      // B. User changing vote: Decrement the OLD option count
      await Post.updateOne(
        { _id: id },
        { $inc: { [`poll.options.${existingVote.optionIndex}.count`]: -1 } },
        sessionOpts
      );
      
      // Remove the old vote record
      await existingVote.deleteOne(sessionOpts);
    }

    // 3. Create the NEW vote record
    await PollVote.create([{ 
      postId: id, 
      userId, 
      optionIndex: optIndex 
    }], sessionOpts);

    // 4. Increment the NEW option count
    const updatedPost = await Post.findOneAndUpdate(
      { _id: id },
      { $inc: { [`poll.options.${optIndex}.count`]: 1 } },
      { ...sessionOpts, new: true }
    ).populate('user', 'name avatar');

    // Commit changes
    if (session) await session.commitTransaction();
    
    // 5. Emit real-time update to socket room
    const io = req.app.get('io');
    if (io) {
      io.emit('post:updated', { 
        _id: updatedPost._id, 
        poll: updatedPost.poll 
      });
    }

    // Return the updated post object
    // We manually attach `userVotedIndex` for the frontend to highlight the selection immediately
    const result = updatedPost.toObject();
    result.poll.userVotedIndex = optIndex; 

    res.json(result);

  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
    }
    console.error('Vote error:', err);
    res.status(400).json({ message: err.message || 'Vote failed' });
  } finally {
    if (session) {
      try { session.endSession(); } catch (_) {}
    }
  }
};