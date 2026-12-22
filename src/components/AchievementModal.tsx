import { motion, AnimatePresence } from 'framer-motion';
import { X, Award, Flame, Trophy, TrendingUp } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useEffect } from 'react';

interface AchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  badgeId: string;
}

function getBadgeDetails(badgeId: string) {
  switch (badgeId) {
    case 'First Steps':
      return {
        title: 'First Steps',
        desc: 'Awarded for recording your very first transaction!',
        icon: <Award className="w-16 h-16 text-sky-400" />
      };
    case 'Super Saver':
      return {
        title: 'Super Saver',
        desc: 'Awarded for saving more than 20% of your monthly budget in your Savings.',
        icon: <Trophy className="w-16 h-16 text-yellow-400" />
      };
    case 'On Track':
      return {
        title: 'On Track',
        desc: 'Awarded when your projected spending for the month is below your total budget.',
        icon: <TrendingUp className="w-16 h-16 text-purple-400" />
      };
    default:
      return {
        title: badgeId || 'Milestone Achieved',
        desc: 'You unlocked a new financial achievement!',
        icon: <Award className="w-16 h-16 text-amber-400" />
      };
  }
}

export function AchievementModal({ isOpen, onClose, badgeId }: AchievementModalProps) {
  useEffect(() => {
    if (isOpen) {
      // Fire confetti when modal opens
      const duration = 3000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 1000 };

      const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

      const interval: any = setInterval(function() {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);
        confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } }));
        confetti(Object.assign({}, defaults, { particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } }));
      }, 250);
      
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  const badge = getBadgeDetails(badgeId);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          
          <motion.div
            initial={{ scale: 0.8, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.8, opacity: 0, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="bg-[#111114] border border-white/10 p-8 rounded-3xl w-full max-w-sm relative overflow-hidden shadow-2xl flex flex-col items-center text-center"
          >
            <div className="w-24 h-24 rounded-2xl bg-[#18181C] border border-white/[0.08] flex items-center justify-center mb-6 relative">
              <motion.div 
                initial={{ scale: 0 }}
                animate={{ scale: 1, rotate: [0, 10, -10, 0] }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
              >
                {badge.icon}
              </motion.div>
            </div>
            
            <h2 className="text-2xl font-display font-bold text-white mb-2">{badge.title}</h2>
            <p className="text-slate-400 text-sm mb-8 leading-relaxed">
              {badge.desc}
            </p>
            
            <button
              onClick={onClose}
              className="btn-12 w-full py-3.5 text-sm"
            >
              <span>Done</span>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
